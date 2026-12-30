# Dependency and application security

The Python runtime uses exact transitive versions in requirements.txt, generated from requirements.in for Python 3.12. Regenerate and retest after upgrades. CI reports all known advisories and gates on unreviewed vulnerabilities.

## Reviewed but unresolved dependency advisory
As of 30 Dec 2026, Pillow 13.0.0 (transitive Streamlit dependency) is affected by CVE-2026-137940 / GHSA-rr9w-vmjp-9cg9. The [official advisory](https://github.com/advisories/GHSA-rr9w-vmjp-9cg9) does not list a patched release. This app does not accept image uploads or call the affected ImageMath operations; it uses bundled trusted illustrations. This reduces exposure but is not a package-level patch. The CI gate temporarily accepts only this CVE, and the separate full report still shows it. Remove the exception after a vendor fix is available and the locked upgrade is tested.

No API credentials are embedded in source. SEC and Yahoo requests use fixed symbols/endpoints. News links require HTTPS and are displayed as provider-attributed metadata rather than fetched as article content.
