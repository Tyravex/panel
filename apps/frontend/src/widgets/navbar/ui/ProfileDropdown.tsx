import { useLocation } from "react-router-dom";
import { ProfileMenu } from "./profile/ProfileMenu";

export function ProfileDropdown() {
  const location = useLocation();
  return (
    <ProfileMenu
      key={`${location.pathname}${location.search}${location.hash}`}
    />
  );
}
