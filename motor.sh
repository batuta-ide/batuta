#!/usr/bin/env bash
# Põe a linguagem Aft dentro do aplicativo já empacotado, conferindo a soma de cada arquivo.
# Onde não há pacote pronto (Mac com Intel, Linux ARM) a Batuta segue sem ela e avisa na Central.
set -euo pipefail
VERSAO=2.7.0
case "${OS_NAME}-${VSCODE_ARCH}" in
  osx-arm64)   ARQ=aft-macos-arm64.tar.gz;  SOMA=31acfab40e677f74614fea247afc072c85292f706f99a24c515fd163de101108 ;;
  linux-x64)   ARQ=aft-linux-x64.tar.gz;    SOMA=21b52613bc35f70564bd8e524cab1bf14b48a94652ef3ab4677628de3ae72e3e ;;
  windows-x64) ARQ=aft-windows-x64.zip;     SOMA=27375bbb4cec27440e36b4b1d1f70d2bbc366a8fa7fda6773d40fede1bea9a13 ;;
  *) echo "Sem pacote da Aft para ${OS_NAME}-${VSCODE_ARCH}"; exit 0 ;;
esac
RAIZ="${1:-.}"
EXT="$( find "${RAIZ}"/VSCode-* -type d -path '*/extensions/batuta-agentes' -not -path '*/node_modules/*' | head -n 1 )"
[[ -n "${EXT}" ]] || { echo "Não achei a extensão dos agentes no pacote" >&2; exit 1; }
mkdir -p "${EXT}/motor"
# sem --retry-all-errors: o curl da maquina de Linux (7.68) nao conhece
for i in 1 2 3 4 5; do
  curl -fsSL --retry 3 -o "${EXT}/motor/${ARQ}" "https://github.com/estevam5s/aft-language/releases/download/v${VERSAO}/${ARQ}" && break
  [[ $i == 5 ]] && { echo "Não consegui baixar a Aft" >&2; exit 1; }
  sleep $((i * 10))
done
if command -v sha256sum >/dev/null; then TEM="$( sha256sum "${EXT}/motor/${ARQ}" | cut -d' ' -f1 )"; else TEM="$( shasum -a 256 "${EXT}/motor/${ARQ}" | cut -d' ' -f1 )"; fi
[[ "${TEM}" == "${SOMA}" ]] || { echo "A soma da Aft não confere" >&2; exit 1; }
printf '{"versao":"%s","arquivo":"%s"}\n' "${VERSAO}" "${ARQ}" > "${EXT}/motor/aft.json"
echo "Aft ${VERSAO} dentro de ${EXT}"
