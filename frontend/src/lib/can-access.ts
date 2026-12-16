import { NavItem } from "@/navigation.config";
import {
  hasAllPermissions,
  hasAnyPermission,
  hasOnlyPermissions,
  PermissionKey,
} from "./permissions";

/** Items with hideIfAnyPermissions are hidden from users who hold any of those (to avoid duplicates). */
export const isHiddenItem = (
  item: NavItem,
  userPermissions: readonly PermissionKey[],
): boolean =>
  Boolean(item.hideIfAnyPermissions?.length) &&
  hasAnyPermission(userPermissions, item.hideIfAnyPermissions!);

export const canAccessItem = (
  item: NavItem,
  userPermissions: readonly PermissionKey[],
): boolean => {
  if (isHiddenItem(item, userPermissions)) return false;

  if (item.onlyPermissions) {
    return hasOnlyPermissions(userPermissions, item.onlyPermissions);
  }

  if (item.allPermissions) {
    return hasAllPermissions(userPermissions, item.allPermissions);
  }

  if (item.anyPermissions) {
    return hasAnyPermission(userPermissions, item.anyPermissions);
  }

  return true; // public
};
