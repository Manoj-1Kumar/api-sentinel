import api from "./api";

export const playgroundService = {
  async execute(payload) {
    const { data } = await api.post("/playground/execute", payload);
    return data;
  },
};
