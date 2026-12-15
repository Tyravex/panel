import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { AccountCredentialStore } from './account-credential.store';
@Module({
  imports: [PrismaModule],
  providers: [AccountCredentialStore],
  exports: [AccountCredentialStore],
})
export class CredentialCoreModule {}
