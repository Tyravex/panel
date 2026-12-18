import { IsString, Length } from 'class-validator';
import type { SystemMailConnectionTestInput } from '@shared/types';

export class MailConnectionTestDto implements SystemMailConnectionTestInput {
  @IsString() @Length(1, 128) confirmationPassword!: string;
}
