import { useParams } from 'react-router-dom';
import { ScheduleHistory } from '@/features/services/schedules/history/ScheduleHistory';
export function ServiceScheduleHistoryPage(){const {id=''}=useParams();return <ScheduleHistory key={id} serviceId={id}/>;}
