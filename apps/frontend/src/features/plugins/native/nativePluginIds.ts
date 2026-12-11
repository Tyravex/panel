import { getBundledFrontendPlugin } from "../sdk/registry";
export const isNativePlugin = (id: string) => !!getBundledFrontendPlugin(id);
