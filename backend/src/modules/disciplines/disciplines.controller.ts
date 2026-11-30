// ===========================================
// Disciplines Controller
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
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { DisciplinesService } from './disciplines.service';
import {
  CreateDisciplineDto,
  UpdateDisciplineDto,
  DisciplineFilterDto,
  DisciplineResponseDto,
} from './dto';
import { Roles, Public, PublicReadThrottle } from '../../common/decorators';
import { ACCIONES } from '../../common/constants';

@ApiTags('Disciplines')
@Controller('disciplines')
export class DisciplinesController {
  constructor(private readonly disciplinesService: DisciplinesService) {}

  @Post()
  @Roles(...ACCIONES.DISCIPLINE_MANAGE)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Crear disciplina',
    description: 'Solo Super Admin y Admin Provincial.',
  })
  @ApiResponse({
    status: 201,
    description: 'Disciplina creada',
    type: DisciplineResponseDto,
  })
  @ApiResponse({
    status: 400,
    description:
      'titulares / maxSuplentes cargados en una disciplina INDIVIDUAL (S21)',
  })
  async create(@Body() createDto: CreateDisciplineDto) {
    return this.disciplinesService.create(createDto);
  }

  @Get()
  @Public() // Lista de disciplinas puede ser consultada sin login para armar combos en frontend
  @PublicReadThrottle()
  // Sin `@CacheControl` (igual que GET /venues): con `public, max-age=600` el
  // navegador seguía mostrando el ícono o el nombre viejo en /disciplinas hasta
  // 10-20 min después de que el admin los cambiara. Sin el encabezado el
  // navegador revalida siempre y Express responde 304 por ETag si no cambió.
  @ApiOperation({
    summary: 'Listar disciplinas',
    description: 'Endpoint público. Paginado y filtrado.',
  })
  @ApiResponse({ status: 200, description: 'Lista de disciplinas' })
  async findAll(@Query() filterDto: DisciplineFilterDto) {
    return this.disciplinesService.findAll(filterDto);
  }

  @Get(':id')
  @Public()
  @PublicReadThrottle()
  @ApiOperation({
    summary: 'Obtener disciplina',
    description: 'Incluye sus categorías asociadas.',
  })
  @ApiResponse({
    status: 200,
    description: 'Datos de la disciplina (incluye sus categorías)',
    type: DisciplineResponseDto,
  })
  @ApiResponse({ status: 404, description: 'No encontrada' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.disciplinesService.findOne(id);
  }

  @Patch(':id')
  @Roles(...ACCIONES.DISCIPLINE_MANAGE)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Actualizar disciplina' })
  @ApiResponse({
    status: 200,
    description: 'Disciplina actualizada',
    type: DisciplineResponseDto,
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateDto: UpdateDisciplineDto,
  ) {
    return this.disciplinesService.update(id, updateDto);
  }

  @Delete(':id')
  @Roles(...ACCIONES.DISCIPLINE_MANAGE)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Eliminar disciplina' })
  @ApiResponse({ status: 200, description: 'Disciplina eliminada' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.disciplinesService.remove(id);
  }
}
