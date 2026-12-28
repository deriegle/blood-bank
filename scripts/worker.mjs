import catalog from '../data/catalog.json' with { type: 'json' }
import { createApi } from './api.mjs'

const api = createApi(catalog)
export default {
  fetch(request) {
    return api(new URL(request.url), request.method)
  },
}
