// Domain API facade. Keeping this entry point separate lets pages use a service
// layer without importing the transport implementation directly.
export { ApiError, api, errorText } from '../shared/api'
