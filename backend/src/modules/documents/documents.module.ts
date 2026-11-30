// ===========================================
// Documents Module
// ===========================================
import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { MinioService } from './minio.service';
import { FileSignaturePipe } from './file-signature.pipe';
import { DniStagingService } from './dni-staging.service';
import { DniStagingScheduler } from './dni-staging.scheduler';

@Module({
  controllers: [DocumentsController],
  providers: [
    DocumentsService,
    MinioService,
    FileSignaturePipe,
    DniStagingService,
    DniStagingScheduler,
  ],
  exports: [DocumentsService, MinioService, DniStagingService],
})
export class DocumentsModule {}
