// @vitest-environment jsdom
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import { cleanup,render,screen,fireEvent,waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { ConfirmEmailChange } from '../ConfirmEmailChange';
const mocks=vi.hoisted(()=>({post:vi.fn(),logout:vi.fn(),setUser:vi.fn()}));
vi.mock('@/shared/api/client',()=>({api:{post:mocks.post}}));
vi.mock('@/shared/session/model/auth.store',()=>({useAuthStore:{getState:()=>({logout:mocks.logout})}}));
vi.mock('@/shared/store/user',()=>({useUser:{getState:()=>({setUser:mocks.setUser})}}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}));
vi.mock('../AuthCard',()=>({AuthCard:({children}:{children:React.ReactNode})=><main>{children}</main>}));
vi.mock('../AuthHeader',()=>({AuthHeader:()=> <h1>Confirm address</h1>}));
beforeEach(()=>{vi.clearAllMocks();localStorage.clear();});afterEach(cleanup);
function mount(){render(<MemoryRouter initialEntries={['/confirm-email-change?id=fixture&token=opaque-proof']}><QueryClientProvider client={new QueryClient()}><ConfirmEmailChange/></QueryClientProvider></MemoryRouter>);}
it('does not consume an email proof on page load and clears local authentication only after explicit successful confirmation',async()=>{
 mocks.post.mockResolvedValue({data:{success:true}});localStorage.setItem('token','old');mount();expect(mocks.post).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'profile.account.confirmEmail'}));
 expect(await screen.findByText('profile.account.emailChangeDone')).toBeTruthy();expect(mocks.post).toHaveBeenCalledWith('/auth/email-change/complete',{id:'fixture',token:'opaque-proof'});expect(mocks.logout).toHaveBeenCalledOnce();expect(localStorage.getItem('token')).toBeNull();
});
it('reports an invalid proof without logging out the unrelated current session',async()=>{
 mocks.post.mockRejectedValue(new Error('expired'));mount();fireEvent.click(screen.getByRole('button',{name:'profile.account.confirmEmail'}));await waitFor(()=>expect(screen.getByRole('alert').textContent).toBe('profile.account.errors.emailLink'));expect(mocks.logout).not.toHaveBeenCalled();
});
