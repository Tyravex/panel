import { Module } from '@nestjs/common';
import { NodesModule } from '@/modules/nodes/nodes.module';
import { TransferPlanService } from './transfer-plan.service';
import { TransferTransportService } from './transfer-transport.service';
import { TransferWorkerService } from './transfer-worker.service';
import {
  ServiceTransferController,
  AgentTransferController,
} from './transfer.controller';

@Module({
  imports: [NodesModule],
  providers: [
    TransferPlanService,
    TransferTransportService,
    TransferWorkerService,
  ],
  controllers: [ServiceTransferController, AgentTransferController],
})
export class ServiceTransfersModule {}
