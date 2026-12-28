// Отдельный поток только отсчитывает время. Таймеры скрытой вкладки браузер будит раз в минуту, этот — нет.
onmessage = (e: MessageEvent<number>) => { setInterval(() => postMessage(null), e.data); };
