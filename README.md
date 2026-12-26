# Tavolone

App per organizzare i tavoli di una cena: persone, menu, tavoli disposti su una pianta vista dall'alto, e il conto dei menu per ogni tavolo ("Tavolo 2: 3 Sushi, 2 Thai").

Serve Node.js 22.13+ (serie 22), 24 o 26+, e [pnpm](https://pnpm.io/installation).

```sh
pnpm install
pnpm dev      # apre l'app su http://localhost:5173
pnpm test     # test della logica
pnpm build    # versione statica in dist/
```

I dati restano nel browser (localStorage). Le schede aperte sullo stesso browser si tengono sincronizzate, ognuna sull'evento che vuole. Puoi tenere più **eventi**, ognuno con i suoi menu, persone e tavoli: il nome in alto si modifica direttamente, e la freccia accanto serve a passare da uno all'altro, crearne, duplicarli o eliminarli. Dal menu **⋯** in alto a destra, con **Esporta / Importa** salvi l'evento aperto in un file `.json` e lo riapri come evento a sé. **Esporta CSV** scarica l'elenco delle persone tavolo per tavolo (tavolo, posto, nome, menu) da aprire in Excel o Fogli Google.

## Come si usa

1. **Menu**: crea i menu (Sushi, Thai, Thai carne, …); ognuno ha un colore che vedi sulle sedie. Una variante è semplicemente un menu in più.
2. **Persone**: con **+ Aggiungi persone** si apre una finestra con una riga a persona (nome e menu); Invio passa alla riga successiva, **Salva** le inserisce tutte insieme. Il menu di una riga si ripete nella successiva, e **+ Nuovo menu…** ne crea uno al salvataggio. Puoi anche incollare in un campo nome un elenco `Nome, Menu` (una per riga) o le colonne di un foglio di calcolo. Se chiudi con nomi non salvati ti viene chiesta conferma. Clicca un nome nella lista per cambiarne il menu o eliminarlo.
3. **Tavoli**: scegli quanti posti e aggiungi un tavolo tondo o rettangolare. Trascinalo per spostarlo, oppure cliccalo e usa le frecce (con Maiusc va più veloce) o **⋯ → Sposta**; "Riordina" li mette in fila.
4. **Sedie**: trascina una persona (⠿) su una sedia. Trascinandola su una sedia occupata le due persone si scambiano; trascinandola sulla lista a sinistra torna "da sistemare".
5. Clicca un tavolo per cambiarne nome, forma e posti. Clicca una sedia nell'elenco per cercare chi far sedere, o il menu accanto al nome per modificarlo. Rotazione (solo rettangolari), svuotamento ed eliminazione sono nel menu **⋯** del tavolo.
6. Dal menu **⋯** in alto, **Stampa…** (o ⌘P) prepara la pianta con l'elenco per tavolo e, dalla pagina successiva, i segnaposto da ritagliare per chi ha un posto. Per un PDF scegli "Salva come PDF" nella finestra di stampa.

La sala si dimensiona da sola (~1,8 m² a posto) e si allarga se sposti i tavoli oltre il bordo.
Rotella o pinch per lo zoom, trascina lo sfondo per muoverti, ⌘Z / ⇧⌘Z per annullare e ripetere.

## Licenza

[MIT](LICENSE)
