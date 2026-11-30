// ===========================================
// Barrido periódico de la zona de paso del DNI
// ===========================================
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DniStagingService } from './dni-staging.service';

const MEDIA_HORA_MS = 30 * 60 * 1000;

/**
 * Borra de `staging/` los archivos que nadie reclamó (más de 2 h). Mismo
 * patrón que `NewsSyncScheduler`: `setInterval` + `unref()`, sin sumar
 * `@nestjs/schedule` por una sola tarea. Varias instancias en paralelo no
 * rompen nada: borrar un objeto ya borrado es un no-op en S3.
 *
 * Apagado en test (`NODE_ENV=test`) y con `DNI_STAGING_SWEEP_ENABLED=false`.
 */
@Injectable()
export class DniStagingScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DniStagingScheduler.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly staging: DniStagingService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const apagado =
      this.config.get<string>('app.nodeEnv') === 'test' ||
      String(this.config.get('DNI_STAGING_SWEEP_ENABLED', 'true')) === 'false';
    if (apagado) return;

    this.timer = setInterval(() => void this.correr(), MEDIA_HORA_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Una pasada. Público para poder probarla sin timers. */
  async correr(): Promise<number> {
    try {
      const borrados = await this.staging.sweepExpired();
      if (borrados > 0) {
        this.logger.log(
          `Barrido de staging: ${borrados} archivo(s) vencido(s) borrado(s)`,
        );
      }
      return borrados;
    } catch (error) {
      this.logger.error(
        `El barrido de staging falló: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return 0;
    }
  }
}
