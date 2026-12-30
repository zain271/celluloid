// Each document belongs to one API. Crossing scopes requires a full navigation.
export const inDemo = typeof location !== 'undefined' && location.pathname.startsWith('/demo/')
export const scoped = (path:string) => inDemo ? '/demo' + path : path
