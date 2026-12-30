export const columnMap = [
  "grid-cols-1 md:grid-cols-1 lg:grid-cols-1",
  "grid-cols-1 md:grid-cols-1 lg:grid-cols-1",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-2",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-4",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-5",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-6",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-7",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-8",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-9",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-10",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-11",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-12",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-13",
  "grid-cols-1 md:grid-cols-2 lg:grid-cols-14",
];

export const iconTopColumnMap = [
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12",
  "grid-cols-1 md:grid-cols-1 lg:grid-cols-1",
  "grid-cols-2 md:grid-cols-2 lg:grid-cols-2",
  "grid-cols-3 md:grid-cols-3 lg:grid-cols-3",
  "grid-cols-4 md:grid-cols-4 lg:grid-cols-4",
  "grid-cols-3 sm:grid-cols-5 lg:grid-cols-5",
  "grid-cols-3 sm:grid-cols-6 lg:grid-cols-6",
  "grid-cols-4 sm:grid-cols-6 lg:grid-cols-7",
  "grid-cols-4 sm:grid-cols-6 lg:grid-cols-8",
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-9",
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10",
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-11",
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12",
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-13",
  "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-14",
];

export function hasServiceWidgetContent(service) {
  if (!service) return false;
  if (service.widgets && service.widgets.length > 0) return true;
  if (service.container && service.server) return true;
  if (service.app) return true;
  return Boolean(service.proxmoxNode && service.proxmoxVMID);
}
