#!/usr/bin/env bash
# shellcheck disable=SC1091,2154

set -e

cp -rp src/stable/* vscode/
cp -rp extensoes/* vscode/extensions/

cat LICENSE licencas/SCRIPTS-LICENSE.txt licencas/CODE-OSS-LICENSE.txt > vscode/LICENSE.txt

cd vscode || { echo "'vscode' dir not found"; exit 1; }

{ set +x; } 2>/dev/null

# {{{ product.json
cp product.json{,.bak}

setpath() {
  local jsonTmp
  { set +x; } 2>/dev/null
  jsonTmp=$( jq --arg 'value' "${3}" "setpath(path(.${2}); \$value)" "${1}.json" )
  echo "${jsonTmp}" > "${1}.json"
  set -x
}

setpath_json() {
  local jsonTmp
  { set +x; } 2>/dev/null
  jsonTmp=$( jq --argjson 'value' "${3}" "setpath(path(.${2}); \$value)" "${1}.json" )
  echo "${jsonTmp}" > "${1}.json"
  set -x
}

setpath "product" "checksumFailMoreInfoUrl" "https://batuta.77-216-203-35.sslip.io/baixar"
setpath "product" "documentationUrl" "https://batuta.77-216-203-35.sslip.io/docs"
setpath_json "product" "extensionsGallery" '{"serviceUrl": "https://open-vsx.org/vscode/gallery", "itemUrl": "https://open-vsx.org/vscode/item", "latestUrlTemplate": "https://open-vsx.org/vscode/gallery/{publisher}/{name}/latest", "controlUrl": "https://raw.githubusercontent.com/EclipseFdn/publish-extensions/refs/heads/master/extension-control/extensions.json"}'

setpath "product" "introductoryVideosUrl" "https://batuta.77-216-203-35.sslip.io/docs"
setpath "product" "keyboardShortcutsUrlLinux" "https://batuta.77-216-203-35.sslip.io/docs/atalhos"
setpath "product" "keyboardShortcutsUrlMac" "https://batuta.77-216-203-35.sslip.io/docs/atalhos"
setpath "product" "keyboardShortcutsUrlWin" "https://batuta.77-216-203-35.sslip.io/docs/atalhos"
setpath "product" "licenseUrl" "https://github.com/estevam5s/batuta/blob/main/LICENSE"
setpath_json "product" "linkProtectionTrustedDomains" '["https://open-vsx.org", "https://batuta.77-216-203-35.sslip.io"]'
setpath "product" "releaseNotesUrl" "https://batuta.77-216-203-35.sslip.io/novidades"
setpath "product" "reportIssueUrl" "https://github.com/estevam5s/batuta/issues/new"
setpath "product" "requestFeatureUrl" "https://batuta.77-216-203-35.sslip.io/contato"
setpath "product" "tipsAndTricksUrl" "https://batuta.77-216-203-35.sslip.io/docs"
setpath "product" "twitterUrl" "https://batuta.77-216-203-35.sslip.io/"

if [[ "${DISABLE_UPDATE}" != "yes" ]]; then
  setpath "product" "updateUrl" "https://batuta.77-216-203-35.sslip.io/versoes"

  setpath "product" "downloadUrl" "https://github.com/estevam5s/batuta/releases"
fi

# if [[ "${OS_NAME}" == "windows" ]]; then
#   setpath_json "product" "win32VersionedUpdate" "true"
# fi

setpath "product" "nameShort" "Batuta"
setpath "product" "nameLong" "Batuta"
setpath "product" "applicationName" "batuta"
setpath "product" "dataFolderName" ".batuta"
setpath "product" "sharedDataFolderName" ".batuta-shared"
setpath "product" "linuxIconName" "batuta"
setpath "product" "quality" "stable"
setpath "product" "urlProtocol" "batuta"
setpath "product" "serverApplicationName" "batuta-server"
setpath "product" "serverDataFolderName" ".batuta-server"
setpath "product" "darwinBundleIdentifier" "com.estevamsouza.batuta"
setpath "product" "win32AppUserModelId" "Estevam.Batuta"
setpath "product" "win32DirName" "Batuta"
setpath "product" "win32MutexName" "batuta"
setpath "product" "win32NameVersion" "Batuta"
setpath "product" "win32RegValueName" "Batuta"
setpath "product" "win32ShellNameShort" "Batuta"
setpath "product" "win32AppId" "{{86E52497-2E0D-4EFC-89C7-C2789C5B351E}"
setpath "product" "win32x64AppId" "{{30509D41-F2D4-41D4-9A2F-9567D60819F8}"
setpath "product" "win32arm64AppId" "{{8C349584-CC92-418D-9C5B-2094FFEFE9ED}"
setpath "product" "win32UserAppId" "{{C9F54D46-AAC8-4D84-B30F-AD0947FDB0B5}"
setpath "product" "win32x64UserAppId" "{{B6E6EB06-0F3E-4B3C-804C-9C23F68D7192}"
setpath "product" "win32arm64UserAppId" "{{0179EB42-024D-4FF6-A763-7FC0AA8E9FB2}"
setpath "product" "tunnelApplicationName" "batuta-tunnel"
setpath "product" "win32TunnelServiceMutex" "batuta-tunnelservice"
setpath "product" "win32TunnelMutex" "batuta-tunnel"
setpath "product" "win32ContextMenu.x64.clsid" "E9671AB4-CE07-49AA-AC8C-F8DF90CAD059"
setpath "product" "win32ContextMenu.arm64.clsid" "7CF2F7AA-2AA2-46F1-9F0F-E7F31853ABB1"

setpath_json "product" "tunnelApplicationConfig" '{}'

jsonTmp=$( jq -s '.[0] * .[1]' product.json ../product.json )
echo "${jsonTmp}" > product.json && unset jsonTmp

cat product.json
# }}}

# include common functions
. ../utils.sh

# {{{ apply patches

echo "APP_NAME=\"${APP_NAME}\""
echo "APP_NAME_LC=\"${APP_NAME_LC}\""
echo "ASSETS_REPOSITORY=\"${ASSETS_REPOSITORY}\""
echo "BINARY_NAME=\"${BINARY_NAME}\""
echo "GH_REPO_PATH=\"${GH_REPO_PATH}\""
echo "GLOBAL_DIRNAME=\"${GLOBAL_DIRNAME}\""
echo "ORG_NAME=\"${ORG_NAME}\""
echo "TUNNEL_APP_NAME=\"${TUNNEL_APP_NAME}\""

if [[ "${DISABLE_UPDATE}" == "yes" ]]; then
  apply_patch ../patches/00-update-disable.patch.yet
fi

for file in ../patches/*.json; do
  if [[ -f "${file}" ]]; then
    apply_actions "${file}"
  fi
done

for file in ../patches/*.patch; do
  if [[ -f "${file}" ]]; then
    apply_patch "${file}"
  fi
done


if [[ -d "../patches/${OS_NAME}/" ]]; then
  for file in "../patches/${OS_NAME}/"*.patch; do
    if [[ -f "${file}" ]]; then
      apply_patch "${file}"
    fi
  done
fi

for file in ../patches/user/*.patch; do
  if [[ -f "${file}" ]]; then
    apply_patch "${file}"
  fi
done
# }}}

set -x

# {{{ install dependencies
export ELECTRON_SKIP_BINARY_DOWNLOAD=1
export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

if [[ "${OS_NAME}" == "linux" ]]; then
  export VSCODE_SKIP_NODE_VERSION_CHECK=1

  if [[ "${npm_config_arch}" == "arm" ]]; then
    export npm_config_arm_version=7
  fi
elif [[ "${OS_NAME}" == "windows" ]]; then
  if [[ "${npm_config_arch}" == "arm" ]]; then
    export npm_config_arm_version=7
  fi
else
  if [[ "${CI_BUILD}" != "no" ]]; then
    clang++ --version
  fi
fi

node build/npm/preinstall.ts

for i in {1..5}; do # try 5 times
  if [[ "${CI_BUILD}" != "no" && "${OS_NAME}" == "osx" ]]; then
    CXX=clang++ npm ci && break
  else
    npm ci && break
  fi

  if [[ $i == 5 ]]; then
    echo "Npm install failed too many times" >&2
    exit 1
  fi
  echo "Npm install failed $i, trying again..."

  sleep $(( 15 * (i + 1)))
done
# }}}

# package.json
cp package.json{,.bak}

setpath "package" "version" "${RELEASE_VERSION%-insider}"

replace 's|Microsoft Corporation|Batuta|' package.json
replace "s|--max-old-space-size=8192|--max-old-space-size=${MAX_OLD_SPACE_SIZE}|" package.json

cp resources/server/manifest.json{,.bak}

setpath "resources/server/manifest" "name" "Batuta"
setpath "resources/server/manifest" "short_name" "Batuta"

# announcements
replace "s|\\[\\/\\* BUILTIN_ANNOUNCEMENTS \\*\\/\\]|$( tr -d '\n' < ../announcements-builtin.json )|" src/vs/workbench/contrib/welcomeGettingStarted/browser/gettingStarted.ts

../undo_telemetry.sh

replace 's|Microsoft Corporation|Batuta|' build/lib/electron.ts
replace 's|([0-9]) Microsoft|\1 Batuta|' build/lib/electron.ts

if [[ "${OS_NAME}" == "linux" ]]; then
  # microsoft adds their apt repo to sources
  # unless the app name is code-oss
  # as we are renaming the application to batuta
  # we need to edit a line in the post install template
  sed -i "s/code-oss/batuta/" resources/linux/debian/postinst.template

  # fix the packages metadata
  # code.appdata.xml
  sed -i 's|Visual Studio Code|Batuta|g' resources/linux/code.appdata.xml
  sed -i 's|https://code.visualstudio.com/docs/setup/linux|https://batuta.77-216-203-35.sslip.io/baixar|' resources/linux/code.appdata.xml
  sed -i 's|https://code.visualstudio.com/home/home-screenshot-linux-lg.png|https://batuta.77-216-203-35.sslip.io/marca/tela.png|' resources/linux/code.appdata.xml
  sed -i 's|https://code.visualstudio.com|https://batuta.77-216-203-35.sslip.io|' resources/linux/code.appdata.xml

  # control.template
  sed -i 's|Microsoft Corporation <vscode-linux@microsoft.com>|Batuta https://github.com/estevam5s/batuta|'  resources/linux/debian/control.template
  sed -i 's|Visual Studio Code|Batuta|g' resources/linux/debian/control.template
  sed -i 's|https://code.visualstudio.com/docs/setup/linux|https://batuta.77-216-203-35.sslip.io/baixar|' resources/linux/debian/control.template
  sed -i 's|https://code.visualstudio.com|https://batuta.77-216-203-35.sslip.io|' resources/linux/debian/control.template

  # code.spec.template
  sed -i 's|Microsoft Corporation|Batuta|' resources/linux/rpm/code.spec.template
  sed -i 's|Visual Studio Code Team <vscode-linux@microsoft.com>|Batuta https://github.com/estevam5s/batuta|' resources/linux/rpm/code.spec.template
  sed -i 's|Visual Studio Code|Batuta|' resources/linux/rpm/code.spec.template
  sed -i 's|https://code.visualstudio.com/docs/setup/linux|https://batuta.77-216-203-35.sslip.io/baixar|' resources/linux/rpm/code.spec.template
  sed -i 's|https://code.visualstudio.com|https://batuta.77-216-203-35.sslip.io|' resources/linux/rpm/code.spec.template

  # snapcraft.yaml
  sed -i 's|Visual Studio Code|Batuta|' resources/linux/rpm/code.spec.template
elif [[ "${OS_NAME}" == "windows" ]]; then
  # code.iss
  sed -i 's|https://code.visualstudio.com|https://batuta.77-216-203-35.sslip.io|' build/win32/code.iss
  sed -i 's|Microsoft Corporation|Batuta|' build/win32/code.iss
fi

cd ..
