import api from "./api";

export const endpointService = {
  async getAll() {
    const { data } = await api.get("/endpoints");
    return data;
  },

  async getById(id) {
    const { data } = await api.get(`/endpoints/${id}`);
    return data;
  },

  async create(payload) {
    const { data } = await api.post("/endpoints", payload);
    return data;
  },

  async update(id, payload) {
    const { data } = await api.patch(`/endpoints/${id}`, payload);
    return data;
  },

  async remove(id) {
    const { data } = await api.delete(`/endpoints/${id}`);
    return data;
  },

  async getHistory(id, params = {}) {
    const { data } = await api.get(`/endpoints/${id}/history`, { params });
    return data;
  },
};
