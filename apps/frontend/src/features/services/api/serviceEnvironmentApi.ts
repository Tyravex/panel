import { workspaceCommand, decodeText, type FileContent } from '../workspace/api/workspaceApi';
import { parseEnvironmentFile } from '../environment/parseEnvironmentFile';
import { getApiErrorMessage } from '@/shared/lib/getApiErrorMessage';
import { api } from '@/shared/api/client';
import type { ServiceEnvironmentFormApi, EnvironmentFormMetadata } from '../environment/types';

export const ownerServiceEnvironmentApi: ServiceEnvironmentFormApi = {
  async load(id) {
    const metadata=(await api.get<EnvironmentFormMetadata>(`/services/${encodeURIComponent(id)}/environment`)).data;
    if(!metadata.sourceFileReadable)return metadata;
    try {
      const file=await workspaceCommand<FileContent>(id,'files.read',{path:'/.env'});
      try{return {...metadata,fileValues:parseEnvironmentFile(decodeText(file.contentBase64)),fileStatus:'loaded'};}catch{return {...metadata,fileStatus:'invalid'};}
    }catch(reason){return {...metadata,fileStatus:getApiErrorMessage(reason)==='FILE_NOT_FOUND'?'missing':'unavailable'};}
  },
  async save(id, values) { return (await api.patch(`/services/${encodeURIComponent(id)}/environment`, values)).data; },
};
