import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AiModule as NestAiModule } from '@nestjs/ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Logger } from '@nestjs/common';
import { KitchenAssistantController } from './kitchen-assistant.controller.js';
import { KitchenAssistantService } from './kitchen-assistant.service.js';
import { SearchModule } from '../search/search.module.js';

const DEFAULT_AI_MODEL = 'gemini-2.5-flash';
/** One attempt, short timeout: a failing model must reach the deterministic
 * fallback fast instead of holding the request. */
const CALL_TIMEOUT = '8s';

const usageLogger = new Logger('AI');

/** AI Kitchen Assistant (FEATURES C6). The model is registered from config;
 * with no AI_API_KEY the provider rejects at call time, which the service
 * catches — startup never depends on a key being present. */
@Module({
  imports: [
    SearchModule,
    NestAiModule.forRootAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        models: {
          default: {
            model: createGoogleGenerativeAI({
              apiKey: config.get<string>('AI_API_KEY') ?? '',
            })(config.get<string>('AI_MODEL') || DEFAULT_AI_MODEL),
            timeout: CALL_TIMEOUT,
            retry: { attempts: 1 },
          },
        },
        onUsage: (event: { label?: string; usage: { totalTokens: number }; cost?: number }) => {
          usageLogger.log(
            `${event.label ?? 'call'}: ${event.usage.totalTokens} tokens` +
              (event.cost !== undefined ? `, cost ${event.cost}` : ''),
          );
        },
      }),
    }),
  ],
  controllers: [KitchenAssistantController],
  providers: [KitchenAssistantService],
  exports: [KitchenAssistantService],
})
export class AiModule {}
