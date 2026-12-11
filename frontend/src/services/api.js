import axios from "axios";

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  withCredentials: true,
  timeout: 90000,
});
client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      !/\/auth\/(me|login|register)$/.test(error.config?.url || "")
    )
      window.dispatchEvent(new Event("bizlens:expired"));
    return Promise.reject(error);
  },
);
export const message = (error) =>
  error.response?.data?.error?.message ||
  error.message ||
  "The request could not be completed.";
export const get = async (url, params, signal) =>
  (await client.get(url, { params, signal })).data.data;
export const post = async (url, data, config) =>
  (await client.post(url, data, config)).data.data;
export const put = async (url, data) => (await client.put(url, data)).data.data;
export const remove = (url) => client.delete(url);
export async function download(url, format, params = {}, body) {
  const config = { params: { ...params, format }, responseType: "blob" };
  let response;
  try {
    response = body
      ? await client.post(url, body, config)
      : await client.get(url, config);
  } catch (error) {
    if (error.response?.data instanceof Blob) {
      try {
        error.response.data = JSON.parse(await error.response.data.text());
      } catch {
        /* keep network message */
      }
    }
    throw error;
  }
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(response.data);
  anchor.download =
    response.headers["content-disposition"]?.match(/filename="([^"]+)"/)?.[1] ||
    "bizlens." + format;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 3000);
}
