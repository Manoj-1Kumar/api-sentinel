import api from "./api";

export const incidentService = {
  async getAll(params = {}) {
    const { data } = await api.get("/incidents", { params });
    return data;
  },

  async getById(id) {
    const { data } = await api.get(`/incidents/${id}`);
    return data;
  },
};
