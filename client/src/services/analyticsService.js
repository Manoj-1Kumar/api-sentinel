import api from "./api";

export const analyticsService = {
  async getOverview(range = "24h") {
    const { data } = await api.get("/analytics/overview", {
      params: { range },
    });
    return data;
  },

  async getEndpointAnalytics(id, range = "24h") {
    const { data } = await api.get(`/analytics/${id}`, {
      params: { range },
    });
    return data;
  },
};
