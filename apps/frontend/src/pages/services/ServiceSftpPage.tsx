import { useParams } from "react-router-dom";
import { ServiceSftpPanel } from "@/features/services/sftp/ServiceSftpPanel";
export function ServiceSftpPage({ admin = false }: { admin?: boolean }) {
  const { id = "" } = useParams();
  return <ServiceSftpPanel id={id} admin={admin} />;
}
