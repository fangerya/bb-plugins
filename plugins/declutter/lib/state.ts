// Shared by the server and the app.

/** Realtime channel: the catalog or the hidden list changed; refetch. */
export const CHANGED = "declutter.changed";

/** Items the catalog keeps, and one report may carry. Far above what any setup shows. */
export const CATALOG_MAX = 1000;
