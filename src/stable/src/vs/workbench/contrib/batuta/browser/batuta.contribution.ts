/*---------------------------------------------------------------------------------------------
 *  Batuta. Licença MIT.
 *--------------------------------------------------------------------------------------------*/

import './media/batuta.css';
import './voz.js';
import { Codicon } from '../../../../base/common/codicons.js';
import { Disposable } from '../../../../base/common/lifecycle.js';
import { mainWindow } from '../../../../base/browser/window.js';
import { localize } from '../../../../nls.js';
import { MenuId, MenuRegistry } from '../../../../platform/actions/common/actions.js';
import { CommandsRegistry, ICommandService } from '../../../../platform/commands/common/commands.js';
import { IConfigurationService } from '../../../../platform/configuration/common/configuration.js';
import { Extensions, IConfigurationRegistry } from '../../../../platform/configuration/common/configurationRegistry.js';
import { ContextKeyExpr } from '../../../../platform/contextkey/common/contextkey.js';
import { IsWebContext } from '../../../../platform/contextkey/common/contextkeys.js';
import { Registry } from '../../../../platform/registry/common/platform.js';
import { IStorageService, StorageScope, StorageTarget } from '../../../../platform/storage/common/storage.js';
import { IWorkspaceContextService, WorkbenchState } from '../../../../platform/workspace/common/workspace.js';
import { registerIcon } from '../../../../platform/theme/common/iconRegistry.js';
import { isDark } from '../../../../platform/theme/common/theme.js';
import { IThemeService } from '../../../../platform/theme/common/themeService.js';
import { contaDaBatuta } from '../../../browser/parts/batutaConta.js';
import { IWorkbenchContribution, registerWorkbenchContribution2, WorkbenchPhase } from '../../../common/contributions.js';
import { ViewContainerLocation } from '../../../common/views.js';
import { IExtensionService } from '../../../services/extensions/common/extensions.js';
import { IHostService } from '../../../services/host/browser/host.js';
import { IWorkbenchLayoutService, Parts } from '../../../services/layout/browser/layoutService.js';
import { IPaneCompositePartService } from '../../../services/panecomposite/browser/panecomposite.js';
import { CHAVE_DA_ABERTURA } from './abertura.js';
import { Aviso, Conversa, TelaDoJarvis } from './jarvisTela.js';
import { fitaDoIcone } from './orbe.js';

const FOTO = 'batuta.fotoDaConta', PAINEL = 'batuta.painelMostrado', ABERTURA = 'batuta.animacaoDeAbertura';
const icone = registerIcon('batuta-agentes', Codicon.commentDiscussion, localize('batuta.icone', "Ícone do botão dos agentes."));

/* ---- botão na barra de cima e menu próprio ao lado de Terminal ---- */

const iconeDaJanela = registerIcon('batuta-janela', Codicon.commentDiscussionSparkle, localize('batuta.iconeJanela', "Ícone da janela dos agentes na barra de cima."));
MenuRegistry.appendMenuItem(MenuId.TitleBar, { command: { id: 'batuta.janela', title: localize('batuta.janelaAbre', "Abrir a janela dos agentes"), icon: iconeDaJanela }, group: 'navigation', order: 99 });
MenuRegistry.appendMenuItem(MenuId.TitleBar, { command: { id: 'batuta.abrir', title: localize('batuta.agentes', "Abrir os agentes"), icon: icone }, group: 'navigation', order: 100 });
const iconeDoJarvis = registerIcon('batuta-jarvis', Codicon.circleLargeFilled, localize('batuta.iconeJarvis', "Ícone do Jarvis na barra de cima."));
MenuRegistry.appendMenuItem(MenuId.TitleBar, { command: { id: '_batuta.jarvis.alterna', title: localize('batuta.jarvis.abre', "Jarvis"), icon: iconeDoJarvis }, group: 'navigation', order: 101 });

const menu = new MenuId('MenubarBatutaMenu');
MenuRegistry.appendMenuItem(MenuId.MenubarMainMenu, { submenu: menu, title: { value: 'Agentes', original: 'Batuta', mnemonicTitle: localize({ key: 'batuta.menu', comment: ['&& denotes a mnemonic'] }, "Age&&ntes") }, order: 8 });
const naWeb = IsWebContext.negate();
const itens: [string, string, string, typeof naWeb?][] = [
	['1', 'batuta.abrir', localize('batuta.m.abrir', "Abrir os agentes")],
	['1', 'batuta.janela', localize('batuta.m.janela', "Abrir a janela dos agentes")],
	['1', 'batuta.nova', localize('batuta.m.nova', "Nova conversa")],
	['1', 'batuta.jarvis', localize('batuta.m.jarvis', "Falar com o Jarvis"), naWeb],
	['1', 'batuta.paleta', localize('batuta.m.paleta', "Todas as ações...")],
	['1', 'batuta.telaCheia', localize('batuta.m.cheia', "Agentes em tela cheia")],
	['2', 'batuta.modelo', localize('batuta.m.modelo', "Escolher o modelo...")],
	['2', 'batuta.contas', localize('batuta.m.contas', "Conectar contas de IA...")],
	['2', 'batuta.modelos', localize('batuta.m.modelos', "Baixar e gerenciar modelos...")],
	['2', 'batuta.skills', localize('batuta.m.skills', "Skills e comandos...")],
	['2', 'batuta.integracoes', localize('batuta.m.integracoes', "Integrações...")],
	['2', 'batuta.central', localize('batuta.m.central', "Central da Batuta")],
	['3', 'batuta.automacoes', localize('batuta.m.automacoes', "Automações..."), naWeb],
	['3', 'batuta.comandoNoTerminal', localize('batuta.m.comando', "Pedir um comando no terminal..."), naWeb],
	['3', 'batuta.navegador', localize('batuta.m.navegador', "Abrir o navegador do agente..."), naWeb],
	['3', 'batuta.comparar', localize('batuta.m.comparar', "Comparar modelos na mesma tarefa..."), naWeb],
	['3', 'batuta.separar', localize('batuta.m.separar', "Trabalhar numa cópia separada"), naWeb],
	['4', 'batuta.github', localize('batuta.m.github', "GitHub: conta e repositórios...")],
	['4', 'batuta.salvarNoGitHub', localize('batuta.m.salvar', "Salvar o projeto no GitHub..."), naWeb],
	['4', 'batuta.copiar', localize('batuta.m.copia', "Guardar cópia das configurações")],
	['5', 'batuta.aftNovo', localize('batuta.m.aft', "Novo projeto em Aft..."), ContextKeyExpr.has('batuta.aft')],
	['6', 'batuta.primeirosPassos', localize('batuta.m.passos', "Primeiros passos")],
];
itens.forEach(([group, id, title, when], order) => MenuRegistry.appendMenuItem(menu, { group, order, when, command: { id, title } }));

/* ---- opção da abertura ---- */

Registry.as<IConfigurationRegistry>(Extensions.Configuration).registerConfiguration({
	id: 'batuta.janela', title: 'Batuta', type: 'object',
	properties: { [ABERTURA]: { type: 'boolean', default: true, description: localize('batuta.abertura', "Mostra a animação quando a Batuta abre. Quem pede menos movimento ao sistema nunca vê.") } }
});

// Padrões que o editor lê antes de as extensões existirem.
Registry.as<IConfigurationRegistry>(Extensions.Configuration).registerDefaultConfigurations([{ overrides: { 'workbench.startupEditor': 'none', 'window.menuBarVisibility': 'classic', 'workbench.secondarySideBar.defaultVisibility': 'hidden', 'workbench.activityBar.experimental.fontSize': 19, 'workbench.statusBar.experimental.fontSize': 14, 'workbench.sideBar.experimental.fontSize': 14 } }]);

/* ---- da janela dos agentes de volta ao editor ---- */

CommandsRegistry.registerCommand('_batuta.janela.editor', accessor => accessor.get(IHostService).focus(mainWindow));

/* ---- foto da conta ---- */

CommandsRegistry.registerCommand('_batuta.fotoDaConta', (accessor, foto: unknown) => {
	const f = typeof foto === 'string' && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]{1,400000}$/.test(foto) ? foto : '';
	accessor.get(IStorageService).store(FOTO, f, StorageScope.APPLICATION, StorageTarget.MACHINE);
	contaDaBatuta.poe(f);
});

class JanelaDaBatuta extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.batuta.janela';
	constructor(
		@IConfigurationService configuracao: IConfigurationService,
		@IStorageService guardado: IStorageService
	) {
		super();
		contaDaBatuta.poe(guardado.get(FOTO, StorageScope.APPLICATION, ''));
		// A abertura toca antes de as configurações existirem: a escolha fica anotada para a próxima vez.
		const anota = () => { try { mainWindow.localStorage.setItem(CHAVE_DA_ABERTURA, configuracao.getValue<boolean>(ABERTURA) === false ? 'nao' : 'sim'); } catch { /* sem armazenamento */ } };
		anota();
		this._register(configuracao.onDidChangeConfiguration(e => { if (e.affectsConfiguration(ABERTURA)) { anota(); } }));
	}
}
registerWorkbenchContribution2(JanelaDaBatuta.ID, JanelaDaBatuta, WorkbenchPhase.BlockRestore);



/* ---- Jarvis: o ícone vivo e a tela no meio ---- */

class JarvisNaJanela extends Disposable implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.batuta.jarvis';
	constructor(
		@ICommandService comandos: ICommandService,
		@IWorkbenchLayoutService janela: IWorkbenchLayoutService,
		@IThemeService temas: IThemeService
	) {
		super();
		const tela = new TelaDoJarvis(mainWindow, () => janela.mainContainer, (c, ...a) => comandos.executeCommand(c, ...a), aberta => { comandos.executeCommand('batuta.jarvisTelaMudou', aberta).catch(() => { /* a extensão ainda não ligou */ }); });
		const icone = () => {
			const claro = !isDark(temas.getColorTheme().type), raiz = mainWindow.document.documentElement;
			raiz.style.setProperty('--batuta-orbe', `url(${fitaDoIcone(mainWindow.document, 0, claro)})`);
			raiz.style.setProperty('--batuta-orbe-ativa', `url(${fitaDoIcone(mainWindow.document, 1, claro)})`);
		};
		icone();
		this._register(temas.onDidColorThemeChange(icone));
		this._register({ dispose: () => tela.fecha() });
		this._register(CommandsRegistry.registerCommand('_batuta.jarvis.alterna', () => tela.alterna()));
		this._register(CommandsRegistry.registerCommand('_batuta.jarvis.abre', () => tela.abre()));
		this._register(CommandsRegistry.registerCommand('_batuta.jarvis.estado', (_a, aviso: Aviso) => tela.estado(aviso ?? {})));
		this._register(CommandsRegistry.registerCommand('_batuta.jarvis.conversa', (_a, conversa: Conversa) => tela.falas(conversa ?? {})));
		this._register(CommandsRegistry.registerCommand('_batuta.jarvis.fala', (_a, o: { texto: string }) => tela.fala(o)));
		this._register(CommandsRegistry.registerCommand('_batuta.jarvis.cala', () => tela.cala()));
	}
}
registerWorkbenchContribution2(JarvisNaJanela.ID, JarvisNaJanela, WorkbenchPhase.BlockRestore);

/* ---- o painel dos agentes vem de uma extensão, e a janela é montada antes dela: sem isto a lateral abre vazia ---- */

class PainelDosAgentes implements IWorkbenchContribution {
	static readonly ID = 'workbench.contrib.batuta.painel';
	constructor(
		@IExtensionService extensoes: IExtensionService,
		@IWorkbenchLayoutService janela: IWorkbenchLayoutService,
		@IPaneCompositePartService paineis: IPaneCompositePartService,
		@IWorkspaceContextService projeto: IWorkspaceContextService,
		@IStorageService guardado: IStorageService
	) {
		extensoes.whenInstalledExtensionsRegistered().then(() => {
			// Na primeira vez em cada projeto o painel já aparece. Depois vale o que a pessoa deixou.
			const primeira = projeto.getWorkbenchState() !== WorkbenchState.EMPTY && !guardado.getBoolean(PAINEL, StorageScope.WORKSPACE, false);
			if (primeira) { guardado.store(PAINEL, true, StorageScope.WORKSPACE, StorageTarget.MACHINE); }
			if ((primeira || janela.isVisible(Parts.AUXILIARYBAR_PART)) && !paineis.getActivePaneComposite(ViewContainerLocation.AuxiliaryBar)) {
				paineis.openPaneComposite('workbench.view.extension.batuta', ViewContainerLocation.AuxiliaryBar, false);
			}
		});
	}
}
registerWorkbenchContribution2(PainelDosAgentes.ID, PainelDosAgentes, WorkbenchPhase.AfterRestored);
