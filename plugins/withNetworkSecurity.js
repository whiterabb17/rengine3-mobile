// Android network security config for self-hosted servers behind a private CA.
//
// reNgine is usually served by Caddy, which can issue certificates from its own CA or use one the
// operator supplies. Android ignores user-installed CAs for apps unless the app opts in, so this
// plugin writes res/xml/network_security_config.xml that trusts:
//   - the system CAs,
//   - CAs the user installed in Settings > Security (set RENGINE_TRUST_USER_CAS=0 to turn this off),
//   - an extra CA bundled at build time (RENGINE_CA_CERT=/path/to/ca.pem, PEM or DER).
// Cleartext stays permitted here because the app itself refuses plain http unless the user turned
// on "Allow unencrypted http" for that server.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const CONFIG_NAME = 'network_security_config';
const CA_RESOURCE = 'rengine_ca';

function buildXml({ trustUser, bundledCa }) {
  const anchors = ['<certificates src="system"/>'];
  if (trustUser) anchors.push('<certificates src="user"/>');
  if (bundledCa) anchors.push(`<certificates src="@raw/${CA_RESOURCE}"/>`);
  return `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            ${anchors.join('\n            ')}
        </trust-anchors>
    </base-config>
</network-security-config>
`;
}

function options() {
  const ca = process.env.RENGINE_CA_CERT;
  if (ca && !fs.existsSync(ca)) {
    throw new Error(`withNetworkSecurity: RENGINE_CA_CERT points at ${ca}, which does not exist.`);
  }
  return {
    trustUser: process.env.RENGINE_TRUST_USER_CAS !== '0',
    bundledCa: ca || null,
  };
}

module.exports = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$['android:networkSecurityConfig'] = `@xml/${CONFIG_NAME}`;
    return cfg;
  });

  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      const opts = options();

      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml', `${CONFIG_NAME}.xml`), buildXml(opts));

      const rawDir = path.join(res, 'raw');
      const target = path.join(rawDir, `${CA_RESOURCE}.pem`);
      if (opts.bundledCa) {
        fs.mkdirSync(rawDir, { recursive: true });
        fs.copyFileSync(opts.bundledCa, target);
      } else if (fs.existsSync(target)) {
        fs.rmSync(target);
      }
      return cfg;
    },
  ]);
};

module.exports.buildXml = buildXml;
