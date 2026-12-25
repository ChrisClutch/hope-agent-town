import {sources} from './town.mjs'
export const sourceOf=url=>sources.includes(url.searchParams.get('via'))?url.searchParams.get('via'):'direct'
