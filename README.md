# Tavolone

App per organizzare i tavoli di una cena: persone, menu, tavoli disposti su una pianta vista dall'alto, e il conto dei menu per ogni tavolo ("Tavolo 2: 3 Sushi, 2 Thai").

```sh
npm install
npm run dev      # apre l'app su http://localhost:5173
npm test         # test della logica
npm run build    # versione statica in dist/
```

I dati restano nel browser (localStorage). Con **Esporta / Importa** salvi e riapri un file `.json`. **Esporta CSV** scarica l'elenco delle persone tavolo per tavolo (tavolo, posto, nome, menu, variante) da aprire in Excel o Fogli Google.

## Come si usa

1. **Menu**: crea i menu (Sushi, Thai, …); ognuno ha un colore che vedi sulle sedie.
2. **Persone**: aggiungile una alla volta o incolla un elenco `Nome, Menu` (una per riga).
3. **Tavoli**: scegli quanti posti e aggiungi un tavolo tondo o rettangolare. Trascinalo per spostarlo; "Disponi in automatico" li mette in fila.
4. **Sedie**: trascina una persona (⠿) su una sedia. Trascinandola su una sedia occupata le due persone si scambiano; trascinandola sulla lista a sinistra torna "da sistemare".
5. Clicca un tavolo per cambiarne nome, forma, posti, rotazione e scegliere chi siede su ogni sedia.

La sala si dimensiona da sola (~1,8 m² a posto) e si allarga se sposti i tavoli oltre il bordo.
Rotella o pinch per lo zoom, trascina lo sfondo per muoverti, ⌘Z / ⇧⌘Z per annullare e ripetere.
