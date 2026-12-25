import { useParams } from "react-router-dom";
import { DatabaseHostEditor } from "@/features/admin-database-hosts/components/DatabaseHostEditor";
export function AdminDatabaseHostEditPage() {
  const { id } = useParams<{ id: string }>();
  return <DatabaseHostEditor key={id} id={id} />;
}
