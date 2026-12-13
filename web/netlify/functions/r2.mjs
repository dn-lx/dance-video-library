import { createNeonApi } from '../../neon-api.mjs';
import { createR2Handler } from '../../r2-api.mjs';

export default createR2Handler({ api: createNeonApi() });
export const config = { path: '/api/r2/:action' };
