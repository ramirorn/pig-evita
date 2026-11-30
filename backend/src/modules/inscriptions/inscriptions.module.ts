// ===========================================
// Inscriptions Module
// ===========================================
import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { InscriptionsController } from './inscriptions.controller';
import { INSCRIPTION_PROVIDERS } from './inscriptions.providers';
import { InscriptionsService } from './inscriptions.service';

@Module({
  // El alta reclama el DNI que se subió a staging.
  imports: [DocumentsModule],
  controllers: [InscriptionsController],
  providers: [...INSCRIPTION_PROVIDERS],
  exports: [InscriptionsService],
})
export class InscriptionsModule {}
