// @vitest-environment jsdom
import { cleanup,fireEvent,screen,waitFor,within } from '@testing-library/react';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { renderWithUnsavedChanges } from '@/shared/lib/test/renderWithUnsavedChanges';
import { ScheduleHistory } from '../ScheduleHistory';
const mocks=vi.hoisted(()=>({history:vi.fn()}));vi.mock('../../schedulesApi',()=>({schedulesApi:mocks}));vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key,i18n:{language:'en'}})}));
let client:QueryClient;beforeEach(()=>{vi.resetAllMocks();client=new QueryClient({defaultOptions:{queries:{retry:false}}});mocks.history.mockResolvedValue({runs:[],nextCursor:null});});afterEach(()=>{cleanup();client.clear();});
const render=()=>renderWithUnsavedChanges(<QueryClientProvider client={client}><ScheduleHistory serviceId="service-1"/></QueryClientProvider>);
it('keeps the result filter scoped to the selected service',async()=>{render();await screen.findByText('services.schedules.noHistory');fireEvent.change(screen.getByLabelText('services.schedules.result'),{target:{value:'FAILED'}});await waitFor(()=>expect(mocks.history).toHaveBeenCalledWith('service-1',{status:'FAILED'},expect.any(AbortSignal)));});
it('shows a confirmed completion result separately from an unconfirmed outcome',async()=>{mocks.history.mockResolvedValue({runs:[{id:'run-1',scheduleId:'rule-1',scheduledAt:'2026-11-18T03:00:00Z',finishedAt:'2026-11-18T03:00:10Z',action:'BACKUP',status:'COMPLETED',phase:'BACKUP_DONE',errorCode:null,schedule:{name:'Night backup'}}],nextCursor:null});render();const name=await screen.findByText('Night backup');const row=within(name.closest('article')!);expect(row.getByText('services.schedules.statuses.COMPLETED')).toBeTruthy();expect(row.queryByText('services.schedules.statuses.UNKNOWN')).toBeNull();});
