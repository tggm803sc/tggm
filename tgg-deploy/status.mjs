import { getDeploymentState } from './state.mjs';

const state = await getDeploymentState();
console.log(JSON.stringify(state, null, 2));
