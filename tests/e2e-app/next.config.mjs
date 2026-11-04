export default {
  allowedDevOrigins: ["127.0.0.1"],
  devIndicators: false,
  webpack(config) {
    // Avoid the bundled WebAssembly hasher crashing under Node 24 on Windows.
    config.output.hashFunction = "sha256";
    return config;
  },
};
