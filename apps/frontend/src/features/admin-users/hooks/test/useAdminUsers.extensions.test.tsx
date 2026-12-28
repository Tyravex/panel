// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { User } from "@/entities/User";
import type { UsersResponse } from "../../api/admin-users.api";
import { useAdminUsers } from "../useAdminUsers";
const mock = vi.hoisted(() => ({get:vi.fn()}));
vi.mock("../../api/admin-users.api", () => ({getAdminUsers:mock.get,updateAdminUserStatus:vi.fn()}));
vi.mock("react-i18next", () => ({useTranslation:()=>({t:(key:string)=>key})}));
vi.mock("@/features/plugins/sdk/registry", () => ({
  PLUGINS_CHANGED_EVENT:"example:plugins-changed",
  getFrontendPlugins:()=>[{
    userList:{
      id:"example.extension",
      canUse:()=>true,
      available:(response:unknown)=>!!response && typeof response==="object" && "extensionReady" in response && response.extensionReady===true,
      params:(state:Readonly<Record<string,string|undefined>>)=>state.filter?{pluginFilter:state.filter}:{},
      unavailable:()=>false,
      Filters:()=>null,Heading:()=>null,Cell:()=>null,
    },
  }],
}));
const response = (extensionReady=true):UsersResponse & {extensionReady:boolean} => ({
  items:[],page:1,pages:4,limit:10,total:40,extensionReady,
});
beforeEach(()=>{
  vi.resetAllMocks();
  useAuthStore.setState({user:{id:1,permissions:["user:read"]} as User,sessionVersion:1});
  mock.get.mockResolvedValue(response());
});
afterEach(()=>{cleanup();useAuthStore.setState({user:null});});
it("drops unavailable plugin query parameters and requests the ordinary first page",async()=>{
  const {result}=renderHook(useAdminUsers);
  await waitFor(()=>expect(result.current.loading).toBe(false));
  act(()=>result.current.extensions[0].onChange({filter:"active"}));
  await waitFor(()=>expect(mock.get).toHaveBeenLastCalledWith(1,"","all",expect.any(AbortSignal),{pluginFilter:"active"}));
  await waitFor(()=>expect(result.current.loading).toBe(false));
  mock.get.mockRejectedValueOnce({response:{status:403,data:{message:"PLUGIN_USER_QUERY_UNAVAILABLE"}}}).mockResolvedValue(response(false));
  act(()=>result.current.setPage(3));
  await waitFor(()=>expect(mock.get).toHaveBeenLastCalledWith(1,"","all",expect.any(AbortSignal),{}));
  await waitFor(()=>expect(result.current.loading).toBe(false));
  expect(result.current.page).toBe(1);
  expect(result.current.extensions[0].state).toEqual({});
  expect(result.current.data).toEqual(response(false));
  expect(result.current.error).toBeNull();
  expect(mock.get).toHaveBeenCalledTimes(4);
});
it("reports an unrelated permission denial without retrying or dropping extension state",async()=>{
  const {result}=renderHook(useAdminUsers);
  await waitFor(()=>expect(result.current.loading).toBe(false));
  mock.get.mockRejectedValueOnce({response:{status:403,data:{message:"USER_READ_REQUIRED"}}});
  act(()=>result.current.extensions[0].onChange({filter:"active"}));
  await waitFor(()=>expect(result.current.error).toBe("adminUsers.loadError"));
  expect(result.current.extensions[0].state).toEqual({filter:"active"});
  expect(mock.get).toHaveBeenCalledTimes(2);
});
it("reports a failed ordinary query without repeatedly requesting the same list",async()=>{
  mock.get.mockRejectedValue({response:{status:403,data:{message:"PLUGIN_USER_QUERY_UNAVAILABLE"}}});
  const {result}=renderHook(useAdminUsers);
  await waitFor(()=>expect(result.current.error).toBe("adminUsers.loadError"));
  expect(mock.get).toHaveBeenCalledTimes(1);
});
