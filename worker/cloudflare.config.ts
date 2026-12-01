import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "sahra-demo",
		compatibilityDate: "2026-11-01",
		entrypoint: "src/index.js",
		domains: [
			"demo.sahratv.app",
		],
		env: {
			MEDIA_BASE: bindings.text("https://o7abeeb.github.io/sahra-demo/media"),
		},
	},
});
