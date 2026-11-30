// ===========================================
// Venues Controller
// ===========================================
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { VenuesService } from './venues.service';
import { ParseUuidFormatPipe } from './uuid-format';
import { CreateVenueDto, UpdateVenueDto, VenueFilterDto } from './dto';
import {
  Roles,
  Public,
  PublicReadThrottle,
  CurrentUser,
} from '../../common/decorators';
import { ACCIONES } from '../../common/constants';
import { ScopeService } from '../../common/scope';
import type { JwtPayload } from '../auth/interfaces';

@ApiTags('Venues')
@Controller('venues')
@ApiBearerAuth('access-token')
export class VenuesController {
  constructor(
    private readonly venuesService: VenuesService,
    private readonly scope: ScopeService,
  ) {}

  @Post()
  @Roles(...ACCIONES.VENUE_MANAGE)
  @ApiOperation({ summary: 'Crear sede' })
  @ApiResponse({ status: 201, description: 'Sede creada' })
  async create(
    @Body() createDto: CreateVenueDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.venuesService.create(
      createDto,
      await this.scope.alcanceDe(actor),
    );
  }

  @Get()
  @Public() // Las sedes pueden ser consultadas públicamente para mapas o información general
  @PublicReadThrottle()
  // Sin `@CacheControl`: el listado devolvía `public, max-age=600`, y el
  // navegador servía esa copia aun después de que el panel invalidara la query
  // (el refetch de TanStack Query pasa por la caché HTTP). Resultado: una sede
  // reactivada, renombrada o con foto nueva no se veía en /sedes hasta 10-20 min
  // después. Sin el encabezado el navegador revalida siempre y Express responde
  // 304 por ETag si no cambió nada.
  @ApiOperation({ summary: 'Listar sedes' })
  @ApiResponse({ status: 200, description: 'Lista de sedes paginada' })
  async findAll(@Query() filterDto: VenueFilterDto) {
    return this.venuesService.findAll(filterDto);
  }

  @Get(':id')
  @Public()
  @PublicReadThrottle()
  @ApiOperation({ summary: 'Obtener sede por ID' })
  async findOne(@Param('id', ParseUuidFormatPipe) id: string) {
    return this.venuesService.findOne(id);
  }

  @Patch(':id')
  @Roles(...ACCIONES.VENUE_MANAGE)
  @ApiOperation({ summary: 'Actualizar sede' })
  async update(
    @Param('id', ParseUuidFormatPipe) id: string,
    @Body() updateDto: UpdateVenueDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.venuesService.update(
      id,
      updateDto,
      await this.scope.alcanceDe(actor),
    );
  }

  @Delete(':id')
  @Roles(...ACCIONES.VENUE_MANAGE)
  @ApiOperation({ summary: 'Eliminar sede' })
  async remove(
    @Param('id', ParseUuidFormatPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.venuesService.remove(id, await this.scope.alcanceDe(actor));
  }
}
