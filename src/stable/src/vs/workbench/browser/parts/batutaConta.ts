/*---------------------------------------------------------------------------------------------
 *  Batuta. Licença MIT.
 *--------------------------------------------------------------------------------------------*/

import { Emitter } from '../../../base/common/event.js';

/** A foto da conta do GitHub conectada na Batuta, para o botão de contas da barra lateral. */
const mudou = new Emitter<void>();

export const contaDaBatuta = {
	foto: '',
	onDidChange: mudou.event,
	poe(foto: string): void {
		if (foto !== this.foto) {
			this.foto = foto;
			mudou.fire();
		}
	}
};
