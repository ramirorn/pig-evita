// ===========================================
// Venue Images Controller — foto principal de la sede
// ===========================================
//
// Controller aparte del de sedes a propósito: el CRUD de sedes no depende de
// MinIO, y los specs que lo montan sin almacenamiento siguen andando igual.
import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  Audit,
  Public,
  PublicAssetThrottle,
  Roles,
  CurrentUser,
} from '../../common/decorators';
import { ACCIONES, AuditAction } from '../../common/constants';
import { ImageSignaturePipe } from '../images/image-signature.pipe';
import { ImageUploadInterceptor } from '../images/image-upload.interceptor';
import { enviarImagen } from '../images/image.util';
import { UploadVenueImageDto } from './dto';
import { VenueImagesService } from './venue-images.service';
import { VenuesService } from './venues.service';
import { ParseUuidFormatPipe } from './uuid-format';
import { ScopeService } from '../../common/scope';
import type { JwtPayload } from '../auth/interfaces';

@ApiTags('Venues')
@Controller('venues')
@ApiBearerAuth('access-token')
export class VenueImagesController {
  constructor(
    private readonly venueImages: VenueImagesService,
    private readonly venues: VenuesService,
    private readonly scope: ScopeService,
  ) {}

  /** VULN-08: la foto de una sede la cambia quien puede gestionar esa sede. */
  private async asegurarAlcance(id: string, actor: JwtPayload) {
    await this.venues.asegurarAlcance(await this.scope.alcanceDe(actor), id);
  }

  @Post(':id/image')
  @Roles(...ACCIONES.VENUE_MANAGE)
  // Para el negocio es un cambio de la sede, no el alta de una: sin esto el
  // interceptor lo registraría como CREATE sobre `venues`.
  @Audit({ action: AuditAction.UPLOAD })
  @UseInterceptors(ImageUploadInterceptor)
  @ApiOperation({
    summary: 'Subir o reemplazar la foto de la sede',
    description:
      'Multipart con el campo `file`: JPG, PNG o WebP de hasta 5 MB, validado por la firma del contenido. ' +
      'Reemplaza la foto anterior (y borra el objeto viejo). Devuelve la sede con `imageUrl`.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: UploadVenueImageDto })
  @ApiResponse({ status: 201, description: 'Sede actualizada, con imageUrl' })
  @ApiResponse({
    status: 400,
    description:
      'Sin archivo, contenido que no es JPG/PNG/WebP o extensión que no coincide',
  })
  @ApiResponse({ status: 401, description: 'Sin sesión' })
  @ApiResponse({ status: 403, description: 'Rol sin permiso VENUE_MANAGE' })
  @ApiResponse({ status: 404, description: 'Sede no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'Otra operación cambió la foto al mismo tiempo',
  })
  @ApiResponse({ status: 422, description: 'La imagen supera los 5 MB' })
  async upload(
    @Param('id', ParseUuidFormatPipe) id: string,
    @UploadedFile(ImageSignaturePipe) file: Express.Multer.File,
    @CurrentUser() actor: JwtPayload,
  ) {
    await this.asegurarAlcance(id, actor);
    return this.venueImages.upload(id, file);
  }

  @Delete(':id/image')
  @Roles(...ACCIONES.VENUE_MANAGE)
  // Sin esto quedaría como DELETE sobre `venues`: parecería que se borró la sede.
  @Audit({ action: AuditAction.UPDATE })
  @ApiOperation({
    summary: 'Quitar la foto de la sede',
    description:
      'Borra el objeto de MinIO y deja la sede sin foto (`imageUrl: null`). ' +
      'Idempotente: sobre una sede sin foto responde 200 igual. Devuelve la sede actualizada.',
  })
  @ApiResponse({
    status: 200,
    description: 'Sede actualizada, con imageUrl null',
  })
  @ApiResponse({ status: 401, description: 'Sin sesión' })
  @ApiResponse({ status: 403, description: 'Rol sin permiso VENUE_MANAGE' })
  @ApiResponse({ status: 404, description: 'Sede no encontrada' })
  async remove(
    @Param('id', ParseUuidFormatPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    await this.asegurarAlcance(id, actor);
    return this.venueImages.remove(id);
  }

  @Get(':id/image')
  @Public()
  @PublicAssetThrottle()
  @ApiOperation({
    summary: 'Foto de la sede (pública)',
    description:
      'Stream de la imagen desde el almacenamiento privado. Usar la `imageUrl` de la sede: ' +
      'lleva `?v=<versión>` y se cachea un año (`immutable`).',
  })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiResponse({ status: 200, description: 'Bytes de la imagen' })
  @ApiResponse({ status: 404, description: 'Sede no encontrada o sin foto' })
  async getImage(
    @Param('id', ParseUuidFormatPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const imagen = await this.venueImages.getImage(id);
    // S9 — helmet pone `Cross-Origin-Resource-Policy: same-site` en toda la
    // API, y eso bloquea el <img> cuando el frontend se sirve desde otro sitio.
    // La foto es pública: se habilita sólo en esta respuesta (el handler corre
    // después de helmet, así que este header lo pisa). Se pone después de
    // buscar la imagen para que un 404 conserve la política global.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    // `?v=<versión>` en la URL: se cachea un año (`immutable`), con o sin sesión.
    await enviarImagen(res, imagen);
  }
}
