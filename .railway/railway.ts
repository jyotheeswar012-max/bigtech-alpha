import { defineRailway, github, project, service } from "railway/iac";

// New Railway projects should use the supported IaC API or dashboard settings.
// Public domain, workspace plan and secret values must be configured in the account.
export default defineRailway(() => {
  const api = service("alpha-api", {
    source: github("jyotheeswar012-max/bigtech-alpha", { branch: "fullstack-v2" }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile",
      watchPatterns: ["api/requirements.txt", "api/service.py", "api/__init__.py", "Dockerfile", ".dockerignore", "constants.py", "market_core.py", "live_data.py", "research_core.py", "sec_core.py"],
    },
    healthcheck: "/health",
    healthcheckTimeout: 60,
    replicas: 1,
  });
  return project("bigtech-alpha", { resources: [api] });
});
