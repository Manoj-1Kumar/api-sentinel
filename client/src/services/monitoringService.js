import api from "./api";

export const monitoringService = {
  async runCheck(endpointId) {
    const { data } = await api.post(`/monitor/${endpointId}/check`);
    return data;
  },
};
