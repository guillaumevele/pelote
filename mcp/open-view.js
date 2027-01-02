/* The screens of "pelote open". They use the page of the demo, with only what the sessions prove. */
;(() => {
  'use strict';
  const langs = ['fr', 'en', 'ja', 'ko', 'zh-Hans', 'zh-Hant', 'es', 'it'];
  const words = {
    home: ['Accueil', 'Home', 'ホーム', '홈', '主页', '首頁', 'Inicio', 'Home'],
    projects: ['Projets', 'Projects', 'プロジェクト', '프로젝트', '项目', '專案', 'Proyectos', 'Progetti'],
    settings: ['Réglages', 'Settings', '設定', '설정', '设置', '設定', 'Ajustes', 'Impostazioni'],
    find: ['Chercher un projet', 'Find a project', 'プロジェクトを探す', '프로젝트 찾기', '查找项目', '尋找專案', 'Buscar un proyecto', 'Cerca un progetto'],
    none: ['Aucun projet ne porte ce nom.', 'No project has this name.', 'この名前のプロジェクトはありません。', '이 이름의 프로젝트가 없습니다.', '没有叫这个名字的项目。', '沒有叫這個名稱的專案。', 'Ningún proyecto tiene ese nombre.', 'Nessun progetto ha questo nome.'],
    recent: ['Projets récents', 'Recent projects', '最近のプロジェクト', '최근 프로젝트', '最近的项目', '最近的專案', 'Proyectos recientes', 'Progetti recenti'],
    all: ['Tous les projets', 'All projects', 'すべてのプロジェクト', '모든 프로젝트', '所有项目', '所有專案', 'Todos los proyectos', 'Tutti i progetti'],
    title: ['Le fil du jour', 'Today’s thread', '今日の流れ', '오늘의 흐름', '今日动态', '今日動態', 'El hilo de hoy', 'Il filo di oggi'],
    waits: ['T’attend', 'Waiting for you', 'あなた待ち', '내 답변 대기', '等你处理', '等你處理', 'Te espera', 'Ti aspetta'],
    active: ['Activité récente', 'Recently active', '直近に動きあり', '방금 활동', '刚有动静', '剛有動靜', 'Actividad reciente', 'Attività recente'],
    activeOne: ['Actif {t}', 'Active {t}', '{t}に活動', '{t} 활동', '{t}有动静', '{t}有動靜', 'Activo {t}', 'Attivo {t}'],
    day: ['Dernières 24 heures', 'Last 24 hours', '過去24時間', '지난 24시간', '过去 24 小时', '過去 24 小時', 'Últimas 24 horas', 'Ultime 24 ore'],
    before: ['Plus anciens', 'Older', 'それ以前', '이전', '更早', '更早', 'Anteriores', 'Meno recenti'],
    everything: ['Tous', 'All', 'すべて', '전체', '全部', '全部', 'Todos', 'Tutti'],
    ended: ['Tour terminé {t}', 'Turn ended {t}', '{t}にターン終了', '{t} 턴 종료', '{t}结束一轮', '{t}結束一輪', 'Turno terminado {t}', 'Turno finito {t}'],
    unknown: ['État inconnu', 'State unknown', '状態不明', '상태 알 수 없음', '状态未知', '狀態未知', 'Estado desconocido', 'Stato sconosciuto'],
    unknownLast: ['État inconnu, dernière trace {t}', 'State unknown, last trace {t}', '状態不明、最後の記録は{t}', '상태 알 수 없음, 마지막 기록 {t}', '状态未知，最后记录于{t}', '狀態未知，最後記錄於{t}', 'Estado desconocido, última señal {t}', 'Stato sconosciuto, ultima traccia {t}'],
    unknownWhy: ['Inconnu veut dire que la session n’a rien écrit depuis plus de cinq minutes au milieu d’un tour. Elle peut travailler, être bloquée ou avoir été fermée.', 'Unknown means that the session wrote nothing for more than five minutes in the middle of a turn. It may be working, blocked or closed.', '「不明」とは、ターンの途中で5分以上何も記録されていないことを指します。作業中、停止中、終了済みのいずれもありえます。', '‘알 수 없음’은 턴 도중 5분 넘게 아무 기록이 없다는 뜻입니다. 작업 중이거나, 막혔거나, 닫혔을 수 있습니다.', '“未知”表示会话在一轮进行中超过五分钟没有写入任何内容。它可能在工作、被卡住或已关闭。', '「未知」表示工作階段在一輪進行中超過五分鐘沒有寫入任何內容。它可能在工作、被卡住或已關閉。', 'Desconocido significa que la sesión no ha escrito nada durante más de cinco minutos en mitad de un turno. Puede estar trabajando, bloqueada o cerrada.', 'Sconosciuto significa che la sessione non ha scritto nulla per più di cinque minuti a metà di un turno. Può essere al lavoro, bloccata o chiusa.'],
    reading: ['Lecture en cours', 'Reading', '読み込み中', '읽는 중', '正在读取', '正在讀取', 'Leyendo', 'Lettura in corso'],
    readingAll: ['Pelote lit encore tes sessions. Les chiffres vont se compléter.', 'Pelote is still reading your sessions. The numbers will fill in.', 'Pelote はまだセッションを読み込んでいます。数字はこれから揃います。', 'Pelote가 아직 세션을 읽고 있습니다. 숫자가 곧 채워집니다.', 'Pelote 仍在读取你的会话，数字会陆续补全。', 'Pelote 仍在讀取你的工作階段，數字會陸續補全。', 'Pelote sigue leyendo tus sesiones. Las cifras se irán completando.', 'Pelote sta ancora leggendo le tue sessioni. I numeri si completeranno.'],
    sessions: ['{n} session|{n} sessions', '{n} session|{n} sessions', 'セッション {n} 件', '세션 {n}개', '{n} 个会话', '{n} 個工作階段', '{n} sesión|{n} sesiones', '{n} sessione|{n} sessioni'],
    sessionsTitle: ['Sessions', 'Sessions', 'セッション', '세션', '会话', '工作階段', 'Sesiones', 'Sessioni'],
    shown: ['Les {n} plus récentes sont affichées.', 'The latest {n} are shown.', '新しい順に {n} 件を表示しています。', '최근 {n}개만 표시합니다.', '仅显示最近 {n} 个。', '僅顯示最近 {n} 個。', 'Se muestran las {n} más recientes.', 'Sono mostrate le {n} più recenti.'],
    began: ['Commencée {t}', 'Started {t}', '{t}に開始', '{t} 시작', '{t}开始', '{t}開始', 'Empezó {t}', 'Iniziata {t}'],
    helpers: ['{n} agent auxiliaire actif|{n} agents auxiliaires actifs', '{n} helper agent active|{n} helper agents active', '補助エージェント {n} 件が活動中', '보조 에이전트 {n}개 활동 중', '{n} 个辅助代理有动静', '{n} 個輔助代理有動靜', '{n} agente auxiliar activo|{n} agentes auxiliares activos', '{n} agente ausiliario attivo|{n} agenti ausiliari attivi'],
    in24: ['sur 24 h', 'in 24 h', '/ 24時間', '/ 24시간', '/ 24 小时', '/ 24 小時', 'en 24 h', 'in 24 ore'],
    atLeast: ['au moins {t}', 'at least {t}', '{t}以上', '최소 {t}', '至少 {t}', '至少 {t}', 'al menos {t}', 'almeno {t}'],
    quietDay: ['Aucune trace sur 24 h', 'No trace in 24 h', '24時間の記録なし', '24시간 동안 기록 없음', '24 小时内无记录', '24 小時內無記錄', 'Sin señales en 24 h', 'Nessuna traccia in 24 ore'],
    measure: ['Une minute compte quand une session y a écrit quelque chose. Les temps d’attente sans écriture ne sont pas comptés.', 'A minute counts when a session wrote something in it. Silent waiting is not counted.', 'セッションが何か書き込んだ分だけを数えます。書き込みのない待ち時間は含みません。', '세션이 무언가를 기록한 1분만 셉니다. 기록 없는 대기 시간은 세지 않습니다.', '只有会话写入过内容的分钟才计入。没有写入的等待不计算。', '只有工作階段寫入過內容的分鐘才計入。沒有寫入的等待不計算。', 'Un minuto cuenta cuando una sesión escribió algo en él. La espera en silencio no se cuenta.', 'Un minuto conta quando una sessione vi ha scritto qualcosa. L’attesa in silenzio non è contata.'],
    partial: ['Une partie des 24 heures est trop volumineuse pour être lue en entier. Ces durées sont des minimums.', 'Part of the last 24 hours is too large to be read whole. These durations are minimums.', '過去24時間の一部は大きすぎて全体を読めません。この時間は最小値です。', '지난 24시간의 일부는 너무 커서 전부 읽을 수 없습니다. 이 시간은 최솟값입니다.', '过去 24 小时的部分内容过大，无法完整读取。这些时长为最小值。', '過去 24 小時的部分內容過大，無法完整讀取。這些時長為最小值。', 'Parte de las últimas 24 horas es demasiado grande para leerla entera. Estas duraciones son mínimos.', 'Una parte delle ultime 24 ore è troppo grande per essere letta tutta. Queste durate sono minimi.'],
    question: ['Une question', 'A question', '質問', '질문', '一个问题', '一個問題', 'Una pregunta', 'Una domanda'],
    plan: ['Un plan à relire', 'A plan to review', '確認する計画', '검토할 계획', '待审阅的计划', '待審閱的計畫', 'Un plan por revisar', 'Un piano da rivedere'],
    form: ['Un formulaire à remplir', 'A form to fill in', '入力フォーム', '작성할 양식', '待填写的表单', '待填寫的表單', 'Un formulario por rellenar', 'Un modulo da compilare'],
    approval: ['Un accord à donner', 'Approval needed', '承認待ち', '승인 요청', '需要批准', '需要核准', 'Una aprobación pendiente', 'Un’approvazione da dare'],
    turn: ['Une question dans la conversation', 'A question in the chat', '会話の中の質問', '대화 속 질문', '对话中的问题', '對話中的問題', 'Una pregunta en el chat', 'Una domanda nella chat'],
    report: ['Signalé par un script', 'Reported by a script', 'スクリプトからの通知', '스크립트가 알림', '由脚本报告', '由腳本回報', 'Avisado por un script', 'Segnalato da uno script'],
    list: ['Une décision de la liste {t}', 'A decision from the list {t}', 'リスト「{t}」の決定事項', '목록 {t}의 결정', '来自清单 {t} 的决定', '來自清單 {t} 的決定', 'Una decisión de la lista {t}', 'Una decisione dalla lista {t}'],
    more: ['Et {n} de plus, pas affichées ici.', 'And {n} more, not shown here.', 'ほかに {n} 件あります（ここには表示していません）。', '이 밖에 {n}개가 더 있습니다(여기에는 표시되지 않음).', '还有 {n} 个未在此显示。', '還有 {n} 個未在此顯示。', 'Y {n} más, que no se muestran aquí.', 'E altre {n}, non mostrate qui.'],
    check: ['À vérifier : l’outil s’est arrêté ou s’est tu avant qu’une réponse soit vue.', 'To check: the tool stopped, or went silent, before an answer was seen.', '要確認：回答が確認される前にツールが停止、または沈黙しました。', '확인 필요: 답변이 확인되기 전에 도구가 멈췄거나 조용해졌습니다.', '待确认：在看到回答之前，工具已停止或没有动静。', '待確認：在看到回答之前，工具已停止或沒有動靜。', 'Por comprobar: la herramienta se detuvo o calló antes de que se viera una respuesta.', 'Da verificare: lo strumento si è fermato o è rimasto in silenzio prima che si vedesse una risposta.'],
    guessed: ['Lu à la fin de son message : il n’attend peut-être pas de réponse.', 'Read at the end of its message: it may not need an answer.', 'メッセージの最後から読み取ったものです。回答が不要な場合もあります。', '메시지 끝에서 읽은 내용입니다. 답변이 필요 없을 수도 있습니다.', '从消息结尾读取：可能不需要回答。', '從訊息結尾讀取：可能不需要回答。', 'Leído al final de su mensaje: quizá no necesite respuesta.', 'Letto alla fine del messaggio: forse non serve una risposta.'],
    fresh: ['à l’instant', 'just now', 'たった今', '방금', '刚刚', '剛剛', 'ahora mismo', 'proprio ora'],
    maybeCodex: ['Codex peut aussi examiner cette demande lui-même.', 'Codex may also review this request by itself.', 'Codex が自らこの要求を審査する場合もあります。', 'Codex가 이 요청을 스스로 검토할 수도 있습니다.', 'Codex 也可能会自行审查此请求。', 'Codex 也可能會自行審查此請求。', 'Codex también puede revisar esta solicitud por su cuenta.', 'Codex può anche esaminare da solo questa richiesta.'],
    maybe: ['Si tu as déjà donné ton accord, la ligne reste jusqu’à la fin de la commande.', 'If you already approved, the line stays until the command ends.', '承認済みの場合も、コマンドが終わるまでこの行は残ります。', '이미 승인했다면 명령이 끝날 때까지 이 줄이 남습니다.', '如果你已批准，这一行会保留到命令结束。', '如果你已核准，這一行會保留到指令結束。', 'Si ya la aprobaste, la línea sigue hasta que termine el comando.', 'Se hai già approvato, la riga resta fino alla fine del comando.'],
    answer: ['Réponds dans {t}', 'Answer in {t}', '{t} で回答', '{t}에서 답변', '在 {t} 中回答', '在 {t} 中回答', 'Responde en {t}', 'Rispondi in {t}'],
    since: ['depuis {t}', 'for {t}', '{t}前から', '{t}째', '已等 {t}', '已等 {t}', 'desde hace {t}', 'da {t}'],
    calm: ['Rien de signalé pour l’instant.', 'Nothing reported right now.', '今のところ通知はありません。', '지금은 알림이 없습니다.', '目前没有收到提醒。', '目前沒有收到提醒。', 'Nada avisado por ahora.', 'Nessuna segnalazione per ora.'],
    listen: ['Savoir quand on t’attend', 'Know when you are needed', '呼ばれたら分かるように', '내가 필요할 때 알기', '知道何时需要你', '知道何時需要你', 'Saber cuándo te esperan', 'Sapere quando serve il tuo intervento'],
    listenWhy: ['Les fichiers de session ne disent pas si un agent t’attend. Pour le savoir, connecte tes outils : cette commande montre le changement et demande ton accord avant de l’écrire.', 'Session files do not say whether an agent is waiting for you. To know, connect your tools: this command shows the change and asks before it writes anything.', 'セッションファイルだけでは、エージェントがあなたを待っているか分かりません。知るにはツールを接続してください。このコマンドは変更内容を示し、書き込む前に確認します。', '세션 파일만으로는 에이전트가 기다리는지 알 수 없습니다. 알려면 도구를 연결하세요. 이 명령은 변경 내용을 보여 주고 쓰기 전에 묻습니다.', '会话文件不会说明代理是否在等你。要知道这一点，请连接你的工具：此命令会先显示改动，并在写入前征求同意。', '工作階段檔案不會說明代理是否在等你。要知道這一點，請連接你的工具：此指令會先顯示變更，並在寫入前徵求同意。', 'Los archivos de sesión no dicen si un agente te espera. Para saberlo, conecta tus herramientas: este comando muestra el cambio y pide permiso antes de escribirlo.', 'I file di sessione non dicono se un agente ti aspetta. Per saperlo, collega i tuoi strumenti: questo comando mostra la modifica e chiede prima di scriverla.'],
    copy: ['Copier', 'Copy', 'コピー', '복사', '复制', '複製', 'Copiar', 'Copia'],
    copied: ['Copié. Colle la commande dans un terminal.', 'Copied. Paste the command in a terminal.', 'コピーしました。ターミナルに貼り付けてください。', '복사했습니다. 터미널에 붙여 넣으세요.', '已复制，请粘贴到终端。', '已複製，請貼到終端機。', 'Copiado. Pega el comando en un terminal.', 'Copiato. Incolla il comando in un terminale.'],
    selected: ['La copie est refusée ici. La commande est sélectionnée.', 'Copying is refused here. The command is selected.', 'ここではコピーできません。コマンドを選択しました。', '여기서는 복사할 수 없습니다. 명령을 선택했습니다.', '此处无法复制，已选中命令。', '此處無法複製，已選取指令。', 'Aquí no se puede copiar. El comando está seleccionado.', 'Qui la copia è rifiutata. Il comando è selezionato.'],
    heard: ['Écouté', 'Listening', '受信中', '수신 중', '正在监听', '正在監聽', 'Escuchando', 'In ascolto'],
    unheard: ['Connecté, rien entendu encore. Ouvre une nouvelle session.', 'Connected, nothing heard yet. Open a new session.', '接続済み、まだ受信なし。新しいセッションを開いてください。', '연결됨, 아직 수신 없음. 새 세션을 여세요.', '已连接，尚未收到消息。请打开新会话。', '已連接，尚未收到訊息。請開啟新的工作階段。', 'Conectado, aún sin señales. Abre una sesión nueva.', 'Collegato, ancora nessun segnale. Apri una nuova sessione.'],
    trust: ['Connecté, rien entendu encore. Ouvre une nouvelle session, tape /hooks et accepte ceux de Pelote.', 'Connected, nothing heard yet. Open a new session, type /hooks and trust the ones from Pelote.', '接続済み、まだ受信なし。新しいセッションで /hooks と入力し、Pelote のフックを信頼してください。', '연결됨, 아직 수신 없음. 새 세션에서 /hooks를 입력하고 Pelote의 훅을 신뢰하도록 설정하세요.', '已连接，尚未收到消息。请打开新会话，输入 /hooks 并信任 Pelote 的钩子。', '已連接，尚未收到訊息。請開啟新的工作階段，輸入 /hooks 並信任 Pelote 的掛鉤。', 'Conectado, aún sin señales. Abre una sesión nueva, escribe /hooks y confía en los de Pelote.', 'Collegato, ancora nessun segnale. Apri una nuova sessione, scrivi /hooks e autorizza quelli di Pelote.'],
    deaf: ['Pas connecté : ses attentes ne sont pas vues', 'Not connected: its waits are not seen', '未接続：待ち状態は分かりません', '연결 안 됨: 대기 상태를 볼 수 없음', '未连接：看不到它的等待', '未連接：看不到它的等待', 'Sin conectar: sus esperas no se ven', 'Non collegato: le sue attese non si vedono'],
    away: ['Ses crochets répondent à un autre dossier de Pelote', 'Its hooks report to another Pelote folder', 'フックは別の Pelote フォルダに通知しています', '훅이 다른 Pelote 폴더에 알리고 있습니다', '它的钩子向另一个 Pelote 文件夹报告', '它的掛鉤向另一個 Pelote 資料夾回報', 'Sus ganchos avisan a otra carpeta de Pelote', 'I suoi hook segnalano a un’altra cartella di Pelote'],
    broken: ['Le dossier de Pelote ne peut pas être lu. Les attentes sont inconnues.', 'Pelote’s folder cannot be read. Waits are unknown.', 'Pelote のフォルダを読めません。待ち状態は不明です。', 'Pelote 폴더를 읽을 수 없습니다. 대기 상태를 알 수 없습니다.', '无法读取 Pelote 文件夹，等待状态未知。', '無法讀取 Pelote 資料夾，等待狀態未知。', 'No se puede leer la carpeta de Pelote. Las esperas se desconocen.', 'La cartella di Pelote non si può leggere. Le attese sono sconosciute.'],
    renewed: ['Pelote a été mise à jour, mais tes outils utilisent encore ses anciens crochets : des notifications peuvent manquer. Cette commande les renouvelle, et demande ton accord.', 'Pelote was updated, but your tools still use its earlier hooks: notifications may be missing. This command renews them, and asks first.', 'Pelote は更新されましたが、ツールはまだ以前のフックを使っています。通知が届かないことがあります。このコマンドは確認のうえでフックを更新します。', 'Pelote가 업데이트되었지만 도구는 아직 이전 훅을 사용합니다. 알림이 빠질 수 있습니다. 이 명령은 먼저 확인을 받고 훅을 새로 고칩니다.', 'Pelote 已更新，但你的工具仍在使用旧的钩子，可能会漏掉通知。此命令会先征求同意，再更新钩子。', 'Pelote 已更新，但你的工具仍在使用舊的掛鉤，可能會漏掉通知。此指令會先徵求同意，再更新掛鉤。', 'Pelote se actualizó, pero tus herramientas aún usan sus ganchos anteriores: pueden faltar notificaciones. Este comando los renueva y pregunta antes.', 'Pelote è stato aggiornato, ma i tuoi strumenti usano ancora gli hook precedenti: possono mancare notifiche. Questo comando li rinnova e chiede prima.'],
    doubtful: ['Une partie des attentes n’est pas lue. Cette commande dit pourquoi et quoi faire.', 'Some waits are not read. This command says why and what to do.', '読み取れていない待ち状態があります。理由と対処はこのコマンドで確認できます。', '일부 대기를 읽지 못했습니다. 이유와 해결 방법은 이 명령이 알려 줍니다.', '有些等待未被读取。此命令会说明原因和处理办法。', '有些等待未被讀取。此指令會說明原因和處理辦法。', 'Algunas esperas no se leen. Este comando dice por qué y qué hacer.', 'Alcune attese non vengono lette. Questo comando dice perché e cosa fare.'],
    empty: ['Aucune session trouvée', 'No session found', 'セッションが見つかりません', '세션을 찾을 수 없습니다', '未找到会话', '找不到工作階段', 'No se encontró ninguna sesión', 'Nessuna sessione trovata'],
    emptyWhy: ['Pelote affiche les sessions que Claude Code et Codex gardent sur cet ordinateur. Ouvre un terminal dans un de tes projets, lance « claude » ou « codex », envoie un premier message : le projet apparaîtra ici tout seul.', 'Pelote shows the sessions that Claude Code and Codex keep on this computer. Open a terminal in one of your projects, run “claude” or “codex” and send a first message: the project will appear here by itself.', 'Pelote は、Claude Code と Codex がこのコンピュータに保存しているセッションを表示します。プロジェクトのフォルダでターミナルを開き、「claude」または「codex」を起動して最初のメッセージを送ると、ここに自動で表示されます。', 'Pelote는 Claude Code와 Codex가 이 컴퓨터에 보관하는 세션을 보여 줍니다. 프로젝트 폴더에서 터미널을 열고 ‘claude’ 또는 ‘codex’를 실행해 첫 메시지를 보내면 여기에 저절로 나타납니다.', 'Pelote 显示 Claude Code 和 Codex 保存在这台电脑上的会话。在你的某个项目中打开终端，运行“claude”或“codex”并发送第一条消息，项目就会自动出现在这里。', 'Pelote 顯示 Claude Code 和 Codex 保存在這台電腦上的工作階段。在你的某個專案中開啟終端機，執行「claude」或「codex」並傳送第一則訊息，專案就會自動出現在這裡。', 'Pelote muestra las sesiones que Claude Code y Codex guardan en este ordenador. Abre un terminal en uno de tus proyectos, ejecuta «claude» o «codex» y envía un primer mensaje: el proyecto aparecerá aquí solo.', 'Pelote mostra le sessioni che Claude Code e Codex conservano su questo computer. Apri un terminale in un tuo progetto, esegui «claude» o «codex» e invia un primo messaggio: il progetto apparirà qui da solo.'],
    emptyOthers: ['Pour {t}, Pelote ne lit pas les sessions : un projet apparaît ici seulement pendant qu’il t’attend.', 'Pelote does not read the sessions of {t}: a project appears here only while it waits for you.', 'Pelote は {t} のセッションを読みません。プロジェクトは、あなたを待っている間だけここに表示されます。', 'Pelote는 {t}의 세션을 읽지 않습니다. 프로젝트는 내 답변을 기다리는 동안에만 여기에 나타납니다.', 'Pelote 不读取 {t} 的会话：项目只在等你处理时才会出现在这里。', 'Pelote 不讀取 {t} 的工作階段：專案只在等你處理時才會出現在這裡。', 'Pelote no lee las sesiones de {t}: un proyecto aparece aquí solo mientras te espera.', 'Pelote non legge le sessioni di {t}: un progetto appare qui solo mentre ti aspetta.'],
    looked: ['Dossiers regardés', 'Folders looked at', '確認したフォルダ', '확인한 폴더', '已查看的文件夹', '已查看的資料夾', 'Carpetas consultadas', 'Cartelle consultate'],
    absent: ['dossier introuvable', 'folder not found', 'フォルダなし', '폴더 없음', '未找到文件夹', '找不到資料夾', 'carpeta no encontrada', 'cartella non trovata'],
    elsewhere: ['Tes sessions sont ailleurs ? Relance Pelote avec CLAUDE_CONFIG_DIR ou CODEX_HOME.', 'Are your sessions elsewhere? Start Pelote again with CLAUDE_CONFIG_DIR or CODEX_HOME.', '別の場所にある場合は、CLAUDE_CONFIG_DIR または CODEX_HOME を指定して Pelote を起動し直してください。', '세션이 다른 곳에 있나요? CLAUDE_CONFIG_DIR 또는 CODEX_HOME을 지정해 Pelote를 다시 시작하세요.', '会话在别处？请设置 CLAUDE_CONFIG_DIR 或 CODEX_HOME 后重新启动 Pelote。', '工作階段在別處？請設定 CLAUDE_CONFIG_DIR 或 CODEX_HOME 後重新啟動 Pelote。', '¿Tus sesiones están en otro sitio? Vuelve a abrir Pelote con CLAUDE_CONFIG_DIR o CODEX_HOME.', 'Le tue sessioni sono altrove? Riavvia Pelote con CLAUDE_CONFIG_DIR o CODEX_HOME.'],
    reads: ['Ce que Pelote lit', 'What Pelote reads', 'Pelote が読むもの', 'Pelote가 읽는 것', 'Pelote 读取的内容', 'Pelote 讀取的內容', 'Qué lee Pelote', 'Cosa legge Pelote'],
    promise: ['Tout reste sur cet ordinateur. Pelote lit les dates, les dossiers et la fin des tours. Le texte de tes conversations n’est ni affiché ni gardé, sauf les questions si tu l’as demandé avec --show-questions. Pelote ne répond jamais à ta place.', 'Everything stays on this computer. Pelote reads dates, folders and the end of turns. The text of your conversations is neither shown nor kept, except the questions if you asked for them with --show-questions. Pelote never answers for you.', 'すべてこのコンピュータの中に留まります。Pelote が読むのは日時、フォルダ、ターンの終わりです。会話の本文は表示も保存もしません。ただし --show-questions を指定した場合の質問は除きます。Pelote があなたの代わりに答えることはありません。', '모든 것이 이 컴퓨터에 남습니다. Pelote는 날짜, 폴더, 턴의 끝을 읽습니다. 대화 내용은 표시하지도 보관하지도 않습니다. 단, --show-questions로 요청한 질문은 예외입니다. Pelote가 대신 답하는 일은 없습니다.', '一切都留在这台电脑上。Pelote 读取日期、文件夹和每轮的结束。对话内容既不显示也不保存，除非你用 --show-questions 要求显示问题。Pelote 绝不会替你回答。', '一切都留在這台電腦上。Pelote 讀取日期、資料夾和每輪的結束。對話內容既不顯示也不保存，除非你用 --show-questions 要求顯示問題。Pelote 絕不會替你回答。', 'Todo se queda en este ordenador. Pelote lee fechas, carpetas y el final de los turnos. El texto de tus conversaciones ni se muestra ni se guarda, salvo las preguntas si lo pediste con --show-questions. Pelote nunca responde por ti.', 'Tutto resta su questo computer. Pelote legge date, cartelle e fine dei turni. Il testo delle tue conversazioni non viene né mostrato né conservato, tranne le domande se lo hai chiesto con --show-questions. Pelote non risponde mai al posto tuo.'],
    older: ['{n} fichier de session plus ancien n’est pas ouvert : des projets ou des sessions peuvent manquer ici.|{n} fichiers de session plus anciens ne sont pas ouverts : des projets ou des sessions peuvent manquer ici.', '{n} older session file is not opened: projects or sessions may be missing here.|{n} older session files are not opened: projects or sessions may be missing here.', '古いセッションファイル {n} 件は開いていません。ここにないプロジェクトやセッションがあるかもしれません。', '오래된 세션 파일 {n}개는 열지 않습니다. 여기에 없는 프로젝트나 세션이 있을 수 있습니다.', '{n} 个较早的会话文件未打开，这里可能缺少部分项目或会话。', '{n} 個較早的工作階段檔案未開啟，這裡可能缺少部分專案或工作階段。', '{n} archivo de sesión más antiguo no se abre: aquí pueden faltar proyectos o sesiones.|{n} archivos de sesión más antiguos no se abren: aquí pueden faltar proyectos o sesiones.', '{n} file di sessione meno recente non viene aperto: qui possono mancare progetti o sessioni.|{n} file di sessione meno recenti non vengono aperti: qui possono mancare progetti o sessioni.'],
    lost: ['{n} fichier illisible, ignoré.|{n} fichiers illisibles, ignorés.', '{n} unreadable file, skipped.|{n} unreadable files, skipped.', '読めないファイル {n} 件を除外しました。', '읽을 수 없는 파일 {n}개를 건너뛰었습니다.', '{n} 个文件无法读取，已跳过。', '{n} 個檔案無法讀取，已略過。', '{n} archivo ilegible, omitido.|{n} archivos ilegibles, omitidos.', '{n} file illeggibile, ignorato.|{n} file illeggibili, ignorati.'],
    gone: ['Pelote ne répond pas. Relance-la dans le terminal, puis ouvre la nouvelle adresse.', 'Pelote does not answer. Start it again in the terminal, then open the new address.', 'Pelote が応答しません。ターミナルで起動し直し、新しいアドレスを開いてください。', 'Pelote가 응답하지 않습니다. 터미널에서 다시 시작하고 새 주소를 여세요.', 'Pelote 没有响应。请在终端重新启动它，然后打开新地址。', 'Pelote 沒有回應。請在終端機重新啟動它，然後開啟新位址。', 'Pelote no responde. Vuelve a iniciarlo en el terminal y abre la nueva dirección.', 'Pelote non risponde. Riavvialo nel terminale, poi apri il nuovo indirizzo.'],
    stopped: ['Pelote ne répond plus. Voici l’état de {t}. Relance cette commande dans le terminal, puis ouvre la nouvelle adresse.', 'Pelote no longer answers. This is the state at {t}. Run this command again in the terminal, then open the new address.', 'Pelote が応答しません。これは {t} 時点の状態です。ターミナルで次のコマンドを実行し直し、新しいアドレスを開いてください。', 'Pelote가 응답하지 않습니다. {t} 기준 상태입니다. 터미널에서 아래 명령을 다시 실행하고 새 주소를 여세요.', 'Pelote 没有响应。这是 {t} 的状态。请在终端重新运行下面的命令，然后打开新地址。', 'Pelote 沒有回應。這是 {t} 的狀態。請在終端機重新執行下面的指令，然後開啟新位址。', 'Pelote ya no responde. Este es el estado de las {t}. Vuelve a ejecutar este comando en el terminal y abre la nueva dirección.', 'Pelote non risponde più. Questo è lo stato delle {t}. Esegui di nuovo questo comando nel terminale, poi apri il nuovo indirizzo.'],
    nWaits: ['{n} attente|{n} attentes', '{n} waiting for you|{n} waiting for you', '待ち {n} 件', '대기 {n}건', '{n} 项等待', '{n} 項等待', '{n} espera|{n} esperas', '{n} attesa|{n} attese'],
    nActive: ['{n} projet actif|{n} projets actifs', '{n} active project|{n} active projects', '活動中のプロジェクト {n} 件', '활동 중인 프로젝트 {n}개', '{n} 个项目有动静', '{n} 個專案有動靜', '{n} proyecto activo|{n} proyectos activos', '{n} progetto attivo|{n} progetti attivi'],
    unseen: ['Attentes non connues', 'Waits not known', '待ち状態は不明', '대기 상태 알 수 없음', '等待状态未知', '等待狀態未知', 'Esperas desconocidas', 'Attese non note'],
    noneRecent: ['Aucun projet récent ne porte ce nom.', 'No recent project has this name.', '最近のプロジェクトにこの名前はありません。', '최근 프로젝트 중에 이 이름은 없습니다.', '最近的项目中没有叫这个名字的。', '最近的專案中沒有叫這個名稱的。', 'Ningún proyecto reciente tiene ese nombre.', 'Nessun progetto recente ha questo nome.'],
    sessionsRecent: ['{n} session récente|{n} sessions récentes', '{n} recent session|{n} recent sessions', '最近のセッション {n} 件', '최근 세션 {n}개', '{n} 个近期会话', '{n} 個近期工作階段', '{n} sesión reciente|{n} sesiones recientes', '{n} sessione recente|{n} sessioni recenti'],
    unlisted: ['Il y a trop de fichiers de session pour tous les regarder : des projets ou des sessions peuvent manquer ici.', 'There are too many session files to look at them all: projects or sessions may be missing here.', 'セッションファイルが多すぎてすべては確認できません。ここにないプロジェクトやセッションがあるかもしれません。', '세션 파일이 너무 많아 모두 확인할 수 없습니다. 여기에 없는 프로젝트나 세션이 있을 수 있습니다.', '会话文件太多，无法全部查看，这里可能缺少部分项目或会话。', '工作階段檔案太多，無法全部查看，這裡可能缺少部分專案或工作階段。', 'Hay demasiados archivos de sesión para mirarlos todos: aquí pueden faltar proyectos o sesiones.', 'Ci sono troppi file di sessione per guardarli tutti: qui possono mancare progetti o sessioni.'],
    listed: ['Dans une liste de décisions', 'In a list of decisions', '決定リストにあり', '결정 목록에 있음', '在决定清单中', '在決定清單中', 'En una lista de decisiones', 'In una lista di decisioni'],
    lists: ['Décisions de tes listes', 'Decisions from your lists', 'リストの決定事項', '내 목록의 결정 사항', '你清单中的决定', '你清單中的決定', 'Decisiones de tus listas', 'Decisioni dalle tue liste'],
    knownAt: ['connue au {t}', 'as of {t}', '{t} 時点', '{t} 기준', '截至 {t}', '截至 {t}', 'a fecha de {t}', 'al {t}'],
    settled: ['Pelote ne sait pas ce qui a été réglé depuis. Ces décisions ne comptent pas parmi les attentes.', 'Pelote does not know what was settled since. These decisions are not counted as waits.', 'その後に決まったかどうかは分かりません。待ち件数には含めていません。', '그 뒤에 결정되었는지는 알 수 없습니다. 대기 건수에는 포함하지 않습니다.', 'Pelote 不知道之后是否已有决定，因此不计入等待。', 'Pelote 不知道之後是否已有決定，因此不計入等待。', 'Pelote no sabe qué se ha resuelto desde entonces. Estas decisiones no cuentan como esperas.', 'Pelote non sa cosa è stato deciso nel frattempo. Queste decisioni non contano come attese.'],
    nReported: ['{n} attente signalée|{n} attentes signalées', '{n} reported as waiting|{n} reported as waiting', '通知された待ち {n} 件', '알려진 대기 {n}건', '已收到 {n} 项等待', '已收到 {n} 項等待', '{n} espera avisada|{n} esperas avisadas', '{n} attesa segnalata|{n} attese segnalate'],
    notHeard: ['non écouté : {t}', 'not heard: {t}', '未受信：{t}', '수신 안 됨: {t}', '未监听：{t}', '未監聽：{t}', 'sin escuchar: {t}', 'non ascoltato: {t}'],
    changed: ['Son branchement a changé : ses attentes peuvent manquer', 'Its connection changed: its waits may be missing', '接続が変わったため、待ち状態が漏れることがあります', '연결이 바뀌어 대기가 빠질 수 있음', '连接有变化，可能漏掉它的等待', '連接有變化，可能漏掉它的等待', 'Su conexión ha cambiado: pueden faltar sus esperas', 'Il collegamento è cambiato: possono mancare le sue attese'],
    barred: ['lecture refusée', 'reading refused', '読み取り不可', '읽기 거부됨', '无法读取', '無法讀取', 'lectura denegada', 'lettura negata'],
    notices: ['Notifications', 'Notifications', '通知', '알림', '通知', '通知', 'Notificaciones', 'Notifiche'],
    noticesOn: ['Une notification arrive sur cet ordinateur quand une nouvelle attente dure, même si cette page est fermée : après environ cinq secondes, ou trente pour une demande d’accord de Codex ou de Mistral Vibe, qui ne disent pas quand tu as répondu. Garde Pelote ouverte dans le terminal.', 'A notification comes on this computer when a new wait lasts, even with this page closed: after about five seconds, or thirty for an approval of Codex or Mistral Vibe, which do not say when you answered. Keep Pelote running in the terminal.', '新しい待ちが続くと、このページを閉じていてもこのコンピュータに通知が届きます。約5秒後、Codex と Mistral Vibe の承認要求は回答済みかどうかが伝わらないため30秒後です。ターミナルで Pelote を起動したままにしてください。', '새 대기가 이어지면 이 페이지를 닫아도 이 컴퓨터에 알림이 옵니다. 약 5초 뒤에 오며, Codex와 Mistral Vibe의 승인 요청은 언제 답했는지 알려 주지 않으므로 30초 뒤에 옵니다. 터미널에서 Pelote를 계속 실행해 두세요.', '新的等待持续一段时间后，即使关闭此页面，这台电脑也会收到通知：大约五秒后；Codex 和 Mistral Vibe 的批准请求则在三十秒后，因为它们不会告知你何时已答复。请让 Pelote 在终端中保持运行。', '新的等待持續一段時間後，即使關閉此頁面，這台電腦也會收到通知：大約五秒後；Codex 和 Mistral Vibe 的核准請求則在三十秒後，因為它們不會告知你何時已答覆。請讓 Pelote 在終端機中保持執行。', 'Llega una notificación a este ordenador cuando una espera nueva se alarga, aunque esta página esté cerrada: tras unos cinco segundos, o treinta para una aprobación de Codex o Mistral Vibe, que no dicen cuándo respondiste. Deja Pelote en marcha en el terminal.', 'Arriva una notifica su questo computer quando una nuova attesa dura, anche con questa pagina chiusa: dopo circa cinque secondi, o trenta per un’approvazione di Codex o Mistral Vibe, che non dicono quando hai risposto. Lascia Pelote in esecuzione nel terminale.'],
    noticesMac: ['Rien ne s’affiche ? Dans Réglages Système, Notifications, autorise « Éditeur de script », et vérifie le mode de concentration.', 'Nothing shows? In System Settings, Notifications, allow “Script Editor”, and check your Focus.', '表示されない場合は、システム設定の「通知」で「スクリプトエディタ」を許可し、集中モードも確認してください。', '표시되지 않나요? 시스템 설정의 알림에서 ‘스크립트 편집기’를 허용하고 집중 모드도 확인하세요.', '没有显示？请在“系统设置”的“通知”中允许“脚本编辑器”，并检查专注模式。', '沒有顯示？請在「系統設定」的「通知」中允許「工序指令編寫程式」，並檢查專注模式。', '¿No aparece nada? En Ajustes del Sistema, Notificaciones, permite «Editor de Scripts» y revisa el modo de concentración.', 'Non appare nulla? In Impostazioni di Sistema, Notifiche, consenti «Script Editor» e controlla la modalità Full immersion.'],
    noticesOff: ['Pelote a été lancée avec --no-notify : aucune notification ne part.', 'Pelote was started with --no-notify: no notification is sent.', 'Pelote は --no-notify 付きで起動されたため、通知は送られません。', 'Pelote가 --no-notify로 시작되어 알림을 보내지 않습니다.', 'Pelote 以 --no-notify 启动，不会发送通知。', 'Pelote 以 --no-notify 啟動，不會傳送通知。', 'Pelote se inició con --no-notify: no se envía ninguna notificación.', 'Pelote è stato avviato con --no-notify: non viene inviata nessuna notifica.'],
    noticesNone: ['Aucune notification ne peut s’afficher ici : la commande du système manque ou a échoué. Cette page montre toujours les attentes.', 'No notification can be shown here: the command of the system is missing or failed. This page still shows the waits.', 'ここでは通知を表示できません。システムのコマンドがないか、失敗しました。待ち状態はこのページで引き続き確認できます。', '여기서는 알림을 표시할 수 없습니다. 시스템 명령이 없거나 실패했습니다. 대기 상태는 이 페이지에 계속 표시됩니다.', '此处无法显示通知：系统命令缺失或失败。此页面仍会显示等待。', '此處無法顯示通知：系統指令缺少或失敗。此頁面仍會顯示等待。', 'Aquí no se puede mostrar ninguna notificación: falta el comando del sistema o ha fallado. Esta página sigue mostrando las esperas.', 'Qui non si può mostrare nessuna notifica: il comando di sistema manca o non ha funzionato. Questa pagina mostra comunque le attese.'],
    ask: ['Un choix à faire', 'A choice to make', '選択してください', '선택 요청', '等你选择', '等你選擇', 'Una elección pendiente', 'Una scelta da fare'],
    askSee: ['Voir les {n} propositions', 'See the {n} choices', '{n} 件の候補を見る', '제안 {n}개 보기', '查看 {n} 个选项', '查看 {n} 個選項', 'Ver las {n} propuestas', 'Vedi le {n} proposte'],
    askBy: ['Posée par un agent ou un script, pas par Pelote.', 'Asked by an agent or a script, not by Pelote.', 'Pelote ではなく、エージェントまたはスクリプトからの質問です。', 'Pelote가 아니라 에이전트나 스크립트가 묻는 질문입니다.', '由代理或脚本提出，并非 Pelote。', '由代理或腳本提出，並非 Pelote。', 'La hace un agente o un script, no Pelote.', 'Posta da un agente o da uno script, non da Pelote.'],
    askSays: ['L’agent explique :', 'The agent says:', 'エージェントの説明：', '에이전트의 설명:', '代理说明：', '代理說明：', 'El agente explica:', 'L’agente spiega:'],
    askNote: ['Commentaire (facultatif)', 'Comment (optional)', 'コメント（任意）', '의견(선택 사항)', '备注（可选）', '備註（選填）', 'Comentario (opcional)', 'Commento (facoltativo)'],
    askFirst: ['Choisis d’abord une proposition.', 'Pick a choice first.', '先に候補を選んでください。', '먼저 제안을 하나 고르세요.', '请先选择一个选项。', '請先選擇一個選項。', 'Elige primero una propuesta.', 'Scegli prima una proposta.'],
    askOnce: ['L’agent recevra ta lettre et ton commentaire, une seule fois. Une réponse envoyée ne change plus.', 'The agent will get your letter and your comment, only once. An answer that is sent cannot change.', 'エージェントには選んだ文字とコメントが一度だけ届きます。送信後は変更できません。', '에이전트는 선택한 글자와 의견을 한 번만 받습니다. 보낸 답변은 바꿀 수 없습니다.', '代理只会收到一次你选的字母和备注。发送后无法更改。', '代理只會收到一次你選的字母和備註。傳送後無法更改。', 'El agente recibirá tu letra y tu comentario una sola vez. Una respuesta enviada ya no cambia.', 'L’agente riceverà la tua lettera e il tuo commento una sola volta. Una risposta inviata non cambia più.'],
    askSend: ['Envoyer', 'Send', '送信', '보내기', '发送', '傳送', 'Enviar', 'Invia'],
    askSendOne: ['Envoyer {t}', 'Send {t}', '{t} を送信', '{t} 보내기', '发送 {t}', '傳送 {t}', 'Enviar {t}', 'Invia {t}'],
    askSending: ['Envoi en cours', 'Sending', '送信中', '보내는 중', '正在发送', '正在傳送', 'Enviando', 'Invio in corso'],
    askSaved: ['Réponse enregistrée : {t}', 'Answer saved: {t}', '回答を保存しました：{t}', '답변 저장됨: {t}', '已保存回答：{t}', '已儲存回答：{t}', 'Respuesta guardada: {t}', 'Risposta salvata: {t}'],
    askZoom: ['Agrandir', 'Enlarge', '拡大', '확대', '放大', '放大', 'Ampliar', 'Ingrandisci'],
    askZoomEnd: ['Fermer', 'Close', '閉じる', '닫기', '关闭', '關閉', 'Cerrar', 'Chiudi'],
    askNone: ['Aucune ne me convient', 'None of these', 'どれも合わない', '마음에 드는 것이 없음', '都不合适', '都不適合', 'Ninguna me convence', 'Nessuna mi convince'],
    askNoneSend: ['Envoyer « aucune »', 'Send “none”', '「どれも合わない」を送信', '“없음” 보내기', '发送“都不合适”', '傳送「都不適合」', 'Enviar «ninguna»', 'Invia «nessuna»'],
    askNoneSaved: ['Réponse enregistrée : aucune', 'Answer saved: none', '回答を保存しました：どれも合わない', '답변 저장됨: 없음', '已保存回答：都不合适', '已儲存回答：都不適合', 'Respuesta guardada: ninguna', 'Risposta salvata: nessuna'],
    askNoneOnce: ['Dis dans le commentaire ce que tu cherches. L’agent recevra ta réponse une seule fois, et elle ne change plus.', 'Say in the comment what you are looking for. The agent will get your answer only once, and it cannot change.', 'どんなものがよいかをコメントに書いてください。エージェントが回答を受け取るのは一度だけで、変更はできません。', '원하는 것을 의견에 적어 주세요. 에이전트는 답변을 한 번만 받으며, 바꿀 수 없습니다.', '请在备注中写下你想要的。代理只会收到一次你的回答，之后无法更改。', '請在備註中寫下你想要的。代理只會收到一次你的回答，之後無法更改。', 'Di en el comentario qué buscas. El agente recibirá tu respuesta una sola vez y no se podrá cambiar.', 'Scrivi nel commento che cosa cerchi. L’agente riceverà la risposta una sola volta e non si potrà cambiare.'],
    askDemoWhy: ['Ton terminal l’affiche. Tu peux fermer cette page.', 'Your terminal shows it. You can close this page.', 'ターミナルに表示されています。このページは閉じてかまいません。', '터미널에 표시됩니다. 이 페이지는 닫아도 됩니다.', '终端会显示它。你可以关闭此页面。', '終端機會顯示它。你可以關閉此頁面。', 'Tu terminal la muestra. Puedes cerrar esta página.', 'Il terminale la mostra. Puoi chiudere questa pagina.'],
    askSavedWhy: ['L’agent qui attend va la lire. S’il s’est arrêté, elle l’attend pendant un jour.', 'The agent that is waiting will read it. If it stopped, the answer waits for it for a day.', '待っているエージェントが読み取ります。停止している場合も、回答は1日残ります。', '기다리는 에이전트가 읽습니다. 에이전트가 멈췄다면 답변은 하루 동안 남아 있습니다.', '正在等待的代理会读取它。如果代理已停止，回答会保留一天。', '正在等待的代理會讀取它。如果代理已停止，回答會保留一天。', 'El agente que espera la leerá. Si se detuvo, la respuesta lo espera durante un día.', 'L’agente in attesa la leggerà. Se si è fermato, la risposta lo aspetta per un giorno.'],
    askTaken: ['Une réponse était déjà enregistrée pour cette question. Celle-ci n’a rien changé.', 'An answer was already saved for this question. This one changed nothing.', 'この質問にはすでに回答が保存されています。今回の送信では何も変わっていません。', '이 질문에는 이미 저장된 답변이 있습니다. 이번 답변으로 바뀐 것은 없습니다.', '此问题已有保存的回答，这次发送没有改变任何内容。', '此問題已有儲存的回答，這次傳送沒有改變任何內容。', 'Ya había una respuesta guardada para esta pregunta. Esta no cambió nada.', 'Per questa domanda c’era già una risposta salvata. Questa non ha cambiato nulla.'],
    askChanged: ['Pelote a redémarré ou la question a changé. Regarde de nouveau les propositions, puis envoie ton choix.', 'Pelote started again or the question changed. Look at the choices again, then send yours.', 'Pelote が再起動したか、質問が変わりました。候補をもう一度確認して送信してください。', 'Pelote가 다시 시작되었거나 질문이 바뀌었습니다. 제안을 다시 보고 선택을 보내세요.', 'Pelote 已重新启动或问题已更改。请重新查看选项后再发送。', 'Pelote 已重新啟動或問題已變更。請重新查看選項後再傳送。', 'Pelote se reinició o la pregunta cambió. Vuelve a mirar las propuestas y envía tu elección.', 'Pelote è stato riavviato o la domanda è cambiata. Guarda di nuovo le proposte, poi invia la tua scelta.'],
    askFailed: ['Pelote n’a pas confirmé l’enregistrement. Ton choix et ton commentaire sont toujours ici : réessaie.', 'Pelote did not confirm that your answer was saved. Your choice and your comment are still here: try again.', '保存を確認できませんでした。選択とコメントは残っています。もう一度お試しください。', '저장이 확인되지 않았습니다. 선택과 의견은 그대로 있습니다. 다시 시도하세요.', 'Pelote 未确认已保存。你的选择和备注仍在这里，请重试。', 'Pelote 未確認已儲存。你的選擇和備註仍在這裡，請重試。', 'Pelote no confirmó que se guardara. Tu elección y tu comentario siguen aquí: inténtalo de nuevo.', 'Pelote non ha confermato il salvataggio. La tua scelta e il tuo commento sono ancora qui: riprova.'],
    askDisk: ['Le disque est plein : ta réponse n’est pas enregistrée. Fais de la place, puis renvoie-la. Ton choix et ton commentaire sont toujours ici.', 'The disk is full, so your answer was not saved. Free some space, then send it again. Your choice and your comment are still here.', 'ディスクの空きがなく、回答を保存できませんでした。空きを増やしてから、もう一度送信してください。選択とコメントは残っています。', '디스크가 가득 차서 답변을 저장하지 못했습니다. 공간을 확보한 뒤 다시 보내세요. 선택과 의견은 그대로 있습니다.', '磁盘已满，回答未保存。请腾出空间后重新发送。你的选择和备注仍在这里。', '磁碟已滿，回答未儲存。請騰出空間後重新傳送。你的選擇和備註仍在這裡。', 'El disco está lleno y tu respuesta no se guardó. Libera espacio y envíala de nuevo. Tu elección y tu comentario siguen aquí.', 'Il disco è pieno e la risposta non è stata salvata. Libera spazio, poi inviala di nuovo. La tua scelta e il tuo commento sono ancora qui.'],
    askGone: ['Pelote a été fermée ou relancée. Copie ton commentaire, puis ouvre la nouvelle adresse : la question y attend toujours.', 'Pelote was closed or started again. Copy your comment, then open the new address: the question still waits there.', 'Pelote が終了または再起動しました。コメントをコピーしてから新しいアドレスを開いてください。質問はそこで待っています。', 'Pelote가 닫혔거나 다시 시작되었습니다. 의견을 복사한 뒤 새 주소를 여세요. 질문은 그곳에 남아 있습니다.', 'Pelote 已关闭或重新启动。请复制你的备注，然后打开新地址：问题仍在那里等待。', 'Pelote 已關閉或重新啟動。請複製你的備註，然後開啟新網址：問題仍在那裡等待。', 'Pelote se cerró o se reinició. Copia tu comentario y abre la nueva dirección: la pregunta sigue esperando allí.', 'Pelote è stato chiuso o riavviato. Copia il tuo commento, poi apri il nuovo indirizzo: la domanda aspetta ancora lì.'],
    askLeft: ['Il reste {n} signe.|Il reste {n} signes.', '{n} character left.|{n} characters left.', '残り {n} 文字です。', '{n}자 남았습니다.', '还可输入 {n} 个字符。', '還可輸入 {n} 個字元。', 'Queda {n} carácter.|Quedan {n} caracteres.', 'Resta {n} carattere.|Restano {n} caratteri.'],
    askLong: ['Ton commentaire est trop long : enlève {n} signe.|Ton commentaire est trop long : enlève {n} signes.', 'Your comment is too long: take out {n} character.|Your comment is too long: take out {n} characters.', 'コメントが長すぎます。{n} 文字減らしてください。', '의견이 너무 깁니다. {n}자를 줄이세요.', '备注太长：请删去 {n} 个字符。', '備註太長：請刪去 {n} 個字元。', 'Tu comentario es demasiado largo: quita {n} carácter.|Tu comentario es demasiado largo: quita {n} caracteres.', 'Il tuo commento è troppo lungo: togli {n} carattere.|Il tuo commento è troppo lungo: togli {n} caratteri.'],
    askWrote: ['Ton commentaire n’a pas été envoyé :', 'Your comment was not sent:', 'コメントは送信されていません：', '의견은 전송되지 않았습니다:', '你的备注未发送：', '你的備註未傳送：', 'Tu comentario no se envió:', 'Il tuo commento non è stato inviato:'],
    askFull: ['Taille réelle', 'Full size', '実際のサイズ', '실제 크기', '实际大小', '實際大小', 'Tamaño real', 'Dimensioni reali'],
    askFit: ['Ajuster à la fenêtre', 'Fit the window', 'ウィンドウに合わせる', '창에 맞추기', '适应窗口', '符合視窗', 'Ajustar a la ventana', 'Adatta alla finestra'],
    askOver: ['Cette question est finie', 'This question is over', 'この質問は終了しました', '끝난 질문입니다', '此问题已结束', '此問題已結束', 'Esta pregunta ha terminado', 'Questa domanda è chiusa'],
    askOverWhy: ['Elle a reçu une réponse, elle a été effacée, ou personne n’y a répondu en un jour.', 'It was answered, it was erased, or nobody answered it in a day.', '回答済み、削除済み、または1日以内に回答がありませんでした。', '답변을 받았거나, 지워졌거나, 하루 동안 아무도 답하지 않았습니다.', '它已有回答、已被删除，或一天内无人回答。', '它已有回答、已被刪除，或一天內無人回答。', 'Recibió una respuesta, se borró o nadie respondió en un día.', 'Ha ricevuto una risposta, è stata cancellata o nessuno ha risposto entro un giorno.'],
    askUnseen: ['Cette image ne peut pas être affichée. Elle ne peut donc pas être choisie.', 'This image cannot be shown, so it cannot be chosen.', 'この画像は表示できないため、選択できません。', '이 이미지는 표시할 수 없어 선택할 수 없습니다.', '此图片无法显示，因此不能选择。', '此圖片無法顯示，因此不能選擇。', 'Esta imagen no se puede mostrar, así que no se puede elegir.', 'Questa immagine non si può mostrare, quindi non si può scegliere.'],
    askLoading: ['Image en cours de chargement', 'Loading the image', '画像を読み込み中', '이미지 불러오는 중', '正在加载图片', '正在載入圖片', 'Cargando la imagen', 'Caricamento dell’immagine'],
    menu: ['Réduire le menu', 'Collapse menu', 'メニューを折りたたむ', '메뉴 접기', '收起菜单', '收合選單', 'Contraer el menú', 'Comprimi il menu']
  };
  const lang = () => { const at = langs.indexOf(document.documentElement.lang); return at < 0 ? 1 : at; };
  const tr = (key, with1 = {}) => {
    const [one, many = one] = words[key][lang()].split('|'), n = with1.n;
    return (n === undefined || n === 1 || n === 0 && lang() === 0 ? one : many).replace(/\{(\w)\}/g, (_, k) => k === 'n' ? n.toLocaleString(document.documentElement.lang) : with1[k]);
  };
  const locale = () => document.documentElement.lang || 'en';
  // Text from this computer goes through here, always.
  const safe = text => eBrut(text), say = (key, values) => safe(tr(key, values));

  const number = (value, unit) => new Intl.NumberFormat(locale(), { style: 'unit', unit, unitDisplay: 'short' }).format(value).replace(/\u202f/g, '\u00a0');
  const lasts = ms => { const min = Math.max(1, Math.round(ms / 60000)); return min < 60 ? number(min, 'minute') : min < 2880 ? number(Math.floor(min / 60), 'hour') + (min < 600 && min % 60 ? ' ' + number(min % 60, 'minute') : '') : number(Math.round(min / 1440), 'day'); };
  // The same rounding as "ago", so that one session has one age everywhere.
  const age = at => { const min = Math.max(1, Math.round((Date.now() - at) / 60000)); return min < 60 ? number(min, 'minute') : min < 1440 ? number(Math.floor(min / 60), 'hour') : number(Math.floor(min / 1440), 'day'); };
  const ago = at => {
    const min = Math.max(0, Math.round((Date.now() - at) / 60000)), relative = new Intl.RelativeTimeFormat(locale(), { style: 'short', numeric: min < 1 ? 'auto' : 'always' });
    return min < 1 ? relative.format(0, 'second') : min < 60 ? relative.format(-min, 'minute') : min < 1440 ? relative.format(-Math.floor(min / 60), 'hour') : relative.format(-Math.floor(min / 1440), 'day');
  };
  const clock = at => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const moment = at => new Date(at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  const toolNames = { claude: 'Claude Code', codex: 'Codex', vibe: 'Mistral Vibe', opencode: 'OpenCode' };
  const marks = { claude: 'claude', codex: 'gpt', vibe: 'mistral', opencode: 'opencode' };
  const tool = id => `<span class="po-outil">${window.marquePixel?.(marks[id]) || ''}<span>${safe(toolNames[id] || '')}</span></span>`;

  let S = null, stopped = false, wanted = '', filter = 'everything', copied = '';
  const project = id => S?.projects.find(row => row.id === id);
  // What surely needs an answer comes first, across every project: the end of a long list is cut.
  const rank = one => one.kind === 'ask' ? -1 : one.quiet ? 3 : one.kind === 'approval' && one.tool !== 'opencode' ? 2 : one.kind === 'turn' ? 1 : 0;
  const waiting = () => S.projects.flatMap(row => row.waits.map(wait => ({ ...wait, row }))).sort((a, b) => rank(a) - rank(b) || a.at - b.at);
  const sure = () => S.projects.reduce((n, row) => n + row.waits.filter(one => !one.quiet).length + (row.moreSure ?? 0), 0);
  const cut = n => n > 0 ? `<p class="po-note">${say('more', { n })}</p>` : '';
  const dayAgo = row => row.minutes > 0;
  const groups = [
    ['waits', row => row.state === 'waiting'],
    ['active', row => row.state === 'active'],
    ['day', row => !['waiting', 'active'].includes(row.state) && dayAgo(row)],
    ['before', row => !['waiting', 'active'].includes(row.state) && !dayAgo(row)]
  ];

  const title = row => `<b class="po-nom">${safe(row.name)}</b>${row.twin ? ` <small class="po-jumeau">${safe(row.twin)}</small>` : ''}`;
  const state = ({ state: is, last }) => {
    const [kind, text] = is === 'waiting' ? ['attend', tr('waits')] : is === 'active' ? ['actif', tr('activeOne', { t: ago(last) })] : is === 'ended' ? ['fini', tr('ended', { t: ago(last) })]
      : is === 'reading' ? ['lit', tr('reading')] : is === 'listed' ? ['liste', tr('listed')] : ['inconnu', last ? tr('unknownLast', { t: ago(last) }) : tr('unknown')];
    return `<span class="po-etat" data-etat="${kind}"><i aria-hidden="true"></i>${safe(text)}</span>`;
  };
  // Older files are not opened: a count is then only the count of the recent ones.
  const some = () => S.older > 0 || S.unlisted;
  const count = n => say(some() ? 'sessionsRecent' : 'sessions', { n });
  const missing = () => some() ? `<p class="po-note">${S.unlisted ? say('unlisted') : say('older', { n: S.older })}</p>` : '';
  // A project may wait in one session and work in another one.
  const both = row => { const live = row.state === 'waiting' && row.sessions.find(one => one.state === 'active'); return state(row) + (live ? state(live) : ''); };
  const spent = row => row.minutes ? (row.partial ? tr('atLeast', { t: lasts(row.minutes * 60000) }) : lasts(row.minutes * 60000)) : '';
  const hours = row => Array.from({ length: 24 }, (_, hour) => row.day.slice(hour * 6, hour * 6 + 6).reduce((a, b) => a + b, 0));
  // One bar for one hour, on the same scale of sixty minutes everywhere.
  const bars = (row, tall = false) => {
    const list = hours(row), high = tall ? 60 : 20;
    const text = list.map((n, i) => n ? `${clock(S.since + i * 3600000)} : ${number(n, 'minute')}` : '').filter(Boolean).join(', ');
    return `<svg class="po-heures" viewBox="0 0 240 ${high}" preserveAspectRatio="none" shape-rendering="crispEdges" ${tall ? `role="img" aria-label="${safe(text || tr('quietDay'))}"` : 'aria-hidden="true"'}>${list.map((n, i) =>
      `<rect class="po-fond" x="${i * 10}" y="${high - 1}" width="8" height="1"/>${n ? `<rect x="${i * 10}" y="${high - Math.max(2, n / 60 * high)}" width="8" height="${Math.max(2, n / 60 * high)}"/>` : ''}`).join('')}</svg>`;
  };

  const card = row => {
    const tools = [...new Set([...row.waits.map(wait => wait.tool), ...row.sessions.map(session => session.tool)])].filter(id => toolNames[id]);
    return `<button type="button" class="po-carte" data-p="${row.id}" data-k="po${row.id}">
      ${tuile({ id: row.id })}<span class="po-tete">${title(row)}</span><span class="po-etats">${both(row)}</span>
      <span class="po-outils">${tools.map(tool).join('')}${row.count ? `<span class="po-n">${count(row.count)}</span>` : ''}</span>
      ${row.count ? `<span class="po-jour">${row.minutes ? `${bars(row)}<span><b>${safe(spent(row))}</b> ${say('in24')}</span>` : `<span>${say('quietDay')}</span>`}</span>` : ''}</button>`;
  };

  const kinds = new Set(['question', 'plan', 'form', 'approval', 'turn', 'report', 'ask']);
  const wait = (one, named = true) => {
    const shownAsk = one.ask && asked('ask-' + one.ask);
    const what = kinds.has(one.kind) ? tr(one.kind) : one.name;
    const images = shownAsk && previewed(shownAsk) ? shownAsk.options.flatMap((option, i) => option.image === undefined ? [] : [i]) : [];
    for (const i of images) load(shownAsk, i);
    const where = toolNames[one.tool] ? tr('answer', { t: toolNames[one.tool] }) + (one.terminal ? ` · ${one.terminal}` : '') : '';
    return `<li class="po-attente" data-k="${one.id}" ${one.quiet ? 'data-doute' : ''}>
      ${named ? `<button type="button" data-p="${one.row.id}">${tuile({ id: one.row.id }, 'p')}${title(one.row)}</button>` : ''}
      <p class="po-quoi"><b>${safe(what)}</b>${Number.isFinite(one.at) ? `<time datetime="${new Date(one.at).toISOString()}">${Date.now() - one.at < 60000 ? say('fresh') : say('since', { t: lasts(Date.now() - one.at) })}</time>` : ''}</p>
      ${shownAsk ? `<p class="po-texte" id="po-q-${shownAsk.id}" dir="auto">${safe(shownAsk.question)}</p>${images.length ? `<div class="po-apercus" data-p="ask-${shownAsk.id}" aria-hidden="true">${images.map(i => `<span>${picture(shownAsk, i)?.url ? `<img src="${picture(shownAsk, i).url}" alt="">` : ''}</span>`).join('')}</div>` : ''}<p class="po-voir"><button type="button" class="b" data-p="ask-${shownAsk.id}" aria-describedby="po-q-${shownAsk.id}">${say('askSee', { n: shownAsk.options.length })}</button></p>` : one.text ? `<p class="po-texte">${safe(one.text)}</p>` : ''}
      ${one.quiet ? `<p class="po-note">${say('check')}</p>` : one.kind === 'approval' && one.tool !== 'opencode' ? `<p class="po-note">${say('maybe')}${one.tool === 'codex' ? ' ' + say('maybeCodex') : ''}</p>` : one.kind === 'turn' ? `<p class="po-note">${say('guessed')}</p>` : ''}
      ${where ? `<p class="po-ou">${window.marquePixel?.(marks[one.tool]) || ''}${safe(where)}</p>` : ''}</li>`;
  };

  // Known as of a date, and maybe settled since: shown apart, without a duration, and never counted.
  const decisions = (rows, more, named = false) => rows.length ? block('listes', say('lists'), `<ul class="po-attentes">${rows.slice(0, 20).map(one => `<li class="po-attente" data-doute data-k="${one.id}">
      ${named ? `<button type="button" data-p="${one.row.id}">${tuile({ id: one.row.id }, 'p')}${title(one.row)}</button>` : ''}
      <p class="po-quoi"><b>${safe(one.text || '')}</b>${Number.isFinite(one.at) ? `<time datetime="${new Date(one.at).toISOString()}">${say('knownAt', { t: moment(one.at) })}</time>` : ''}</p>
      <p class="po-note">${say('list', { t: one.list || '' })}</p></li>`).join('')}</ul>${cut(rows.length - 20 + more)}<p class="po-note">${say('settled')}</p>`) : '';

  const orders = { connect: () => S.command, waiting: () => S.run + ' waiting', open: () => S.run + ' open', update: () => S.hooks.update };
  const command = what => `<div class="po-commande"><code translate="no" id="po-${what}" tabindex="0">${safe(orders[what]())}</code>
    <button type="button" class="b" data-po-copie="${what}">${say('copy')}</button></div><p class="po-note" role="status">${copied && copied[0] === what ? say(copied[1]) : ''}</p>`;
  const deafOnes = () => S.hooks.rows.filter(row => row.state !== 'heard');
  const listening = () => {
    const { rows, unreadable, doubt } = S.hooks, keys = { broken: 'changed' };
    if (unreadable) return `<p class="po-note">${say('broken')}</p>`;
    const list = rows.map(row => `<li data-ecoute="${row.state}">${tool(row.tool)}${row.folder ? `<code translate="no">${safe(row.folder)}</code>` : ''}<span>${say(row.state === 'unheard' && row.tool === 'codex' ? 'trust' : keys[row.state] ?? row.state)}</span></li>`).join('');
    const needed = !rows.length || rows.some(row => row.state === 'deaf');
    return `${needed ? `<p>${say('listenWhy')}</p>` : ''}${list ? `<ul class="po-ecoute">${list}</ul>` : ''}${needed ? command('connect') : ''}${S.hooks.update ? `<p class="po-suite">${say('renewed')}</p>${command('update')}` : ''}${doubt || rows.some(row => row.state === 'away') ? `<p class="po-suite">${say('doubtful')}</p>${command('waiting')}` : ''}`;
  };
  const option = text => text.replace(/--[a-z-]+/, '<span class="po-option">$&</span>');
  const notices = () => !S.notify ? '' : block('notifications', say('notices'), S.notify === 'on' ? `<p>${say('noticesOn')}</p>${/Mac/.test(navigator.platform) ? `<p class="po-note">${say('noticesMac')}</p>` : ''}`
    : `<p>${option(say(S.notify === 'off' ? 'noticesOff' : 'noticesNone'))}</p>`);
  const folders = () => `<ul class="po-dossiers">${S.tools.map(one => `<li>${tool(one.id)}<span>${one.folders.map(folder => `<code translate="no">${safe(folder)}</code>`).join('')}</span>
    ${one.barred ? `<b>${say('barred')}</b>` : one.found ? `<b>${count(one.sessions)}</b>` : `<span class="po-n">${say('absent')}</span>`}</li>`).join('')}</ul>`;
  const block = (name, heading, content, action = '') => `<section class="po-bloc" data-k="po-${name}"><header><h2>${heading}</h2>${action}</header>${content}</section>`;
  const head = (heading, under = '', read = '') => `<div class="tete po-entete" data-brut><div><h1 ${read}>${heading}</h1></div>${under ? `<p class="sous">${under}</p>` : ''}</div>`;
  const notes = () => [stopped && ['stop', tr('stopped', { t: clock(S.at) })], S.reading && !stopped && ['lit', tr('readingAll')]].filter(Boolean)
    .map(([kind, text]) => `<p class="po-avis" data-brut data-avis="${kind}" data-k="avis-${kind}" role="status">${safe(text)}${kind === 'stop' ? ` <code translate="no">${safe(orders.open())}</code>` : ''}</p>`).join('');

  const nothing = () => {
    // Claude Code and Codex keep sessions that Pelote reads. The two others are only heard: someone who connected nothing else has no session to open.
    const on = S.hooks.rows.filter(row => row.state !== 'deaf').map(row => row.tool), others = ['vibe', 'opencode'].filter(id => on.includes(id)), only = others.length && !on.some(id => !others.includes(id));
    return `${head(say(only ? 'title' : 'empty'))}${notes()}<div class="po-vide" data-brut><div class="po-vide-ciel" aria-hidden="true">${irisFil.ciel(false)}</div>${only ? '' : `<p class="po-dire">${say('emptyWhy')}</p>`}${others.length ? `<p class="po-dire">${say('emptyOthers', { t: others.map(id => toolNames[id]).join(', ') })}</p>` : ''}
    <div class="po-deux">${block('dossiers', say('looked'), folders() + `<p class="po-note">${say('elsewhere')}</p>`)}${block('ecoute', say('listen'), listening())}</div></div>`;
  };

  const homeView = () => {
    if (!S.projects.length) return S.reading ? head(say('title')) + notes() : nothing();
    const all = waiting(), open = sure(), active = S.projects.filter(row => row.sessions.some(one => one.state === 'active')).length;
    const day = irisFil.projets(), series = day.length ? heuresEnsemble(day, D) : null;
    // Zero is only said of the tools that were heard at least once.
    const heard = S.hooks.rows.some(row => row.state === 'heard'), deaf = deafOnes().map(row => toolNames[row.tool] + (row.folder ? ` (${row.folder})` : ''));
    // What cannot be read may hide a wait: then no zero, and no calm.
    const unsure = S.hooks.doubt || S.hooks.unreadable;
    const known = (!heard || unsure) && !open ? say('unseen') : say(deaf.length || unsure ? 'nReported' : 'nWaits', { n: open }) + (deaf.length ? ', ' + say('notHeard', { t: deaf.join(', ') }) : '');
    const lead = `${safe(new Date(S.at).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))} · ${known} · ${say('nActive', { n: active })}`;
    const recent = S.projects.slice(0, 6);
    const landscape = series ? `<div class="po-paysage" data-k="po-paysage">${irisFil.trame(series, '')}<p class="po-note" data-brut>${say('measure')}${S.partial ? ' ' + say('partial') : ''}</p></div>` : '';
    const attention = all.length ? block('attentes', say('waits'), `<ul class="po-attentes">${all.slice(0, 20).map(one => wait(one)).join('')}</ul>${cut(all.length - 20 + S.projects.reduce((n, row) => n + (row.more ?? 0), 0))}`)
      : heard && !unsure ? block('attentes', say('waits'), `<p class="po-calme">${say('calm')}</p>`) : '';
    const hooks = deafOnes().length || S.hooks.update || S.hooks.doubt || S.hooks.unreadable || !S.hooks.rows.length ? block('ecoute', say('listen'), listening()) : '';
    return `${head(say('title'), lead)}${notes()}<div class="po-accueil"><div>${landscape}<div data-brut>${attention}${hooks}${decisions(S.projects.flatMap(row => (row.decisions ?? []).map(one => ({ ...one, row }))), S.projects.reduce((n, row) => n + (row.moreDecisions ?? 0), 0), true)}</div></div>
      <div data-brut>${recent.length ? block('recents', say('recent'), `<div class="po-cartes po-une">${recent.map(card).join('')}</div>`, `<button type="button" class="po-lien" data-p="projets">${say('all')}${ic('dr')}</button>`) : ''}</div></div>`;
  };

  const plain = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const projectsView = () => {
    if (!S.projects.length) return homeView();
    const found = S.projects.filter(row => plain(row.name + ' ' + (row.twin ?? '')).includes(plain(wanted.trim())));
    const filled = groups.map(([name, test]) => [name, found.filter(test)]).filter(([, rows]) => rows.length);
    if (filter !== 'everything' && !filled.some(([name]) => name === filter)) filter = 'everything';
    const chip = (name, n) => `<button type="button" data-po-filtre="${name}" data-k="po-f-${name}" aria-pressed="${filter === name}"><b>${n}</b><span>${say(name)}</span></button>`;
    return `${head(say('projects'))}${notes()}<div data-brut data-k="po-projets"><label class="po-cherche" data-k="po-cherche">${ic('loupe')}<input id="po-q" type="search" autocomplete="off" spellcheck="false" placeholder="${say('find')}" aria-label="${say('find')}"></label>
      ${filled.length > 1 ? `<div class="ip-filtres po-filtres" role="group" aria-label="${say('projects')}" data-k="po-filtres">${chip('everything', found.length)}${filled.map(([name, rows]) => chip(name, rows.length)).join('')}</div>` : ''}
      ${filled.filter(([name]) => filter === 'everything' || filter === name).map(([name, rows]) => block('g-' + name, say(name), `<div class="po-cartes">${rows.map(card).join('')}</div>`)).join('') || `<p class="po-calme">${say(some() ? 'noneRecent' : 'none')}</p>`}${missing()}</div>`;
  };

  const session = one => `<li data-k="${one.id}">${tool(one.tool)}${state(one)}<span class="po-dates">${one.since ? say('began', { t: moment(one.since) }) : ''}${one.helpers ? `<span>${say('helpers', { n: one.helpers })}</span>` : ''}</span>
    <span class="po-duree">${one.minutes ? `<b>${safe(spent(one))}</b> ${say('in24')}` : ''}</span></li>`;
  const projectView = row => `<button type="button" class="po-retour" data-brut data-p="projets">${ic('ga')}${say('projects')}</button><div class="tete ph po-entete po-fiche" data-brut><div>${tuile({ id: row.id }, 'gd')}<h1>${safe(row.name)}</h1></div><p class="sous">${row.twin ? `<span class="po-jumeau">${safe(row.twin)}</span>` : ''}${both(row)}</p></div>${notes()}
    <div class="po-accueil" data-brut><div>${row.waits.length ? block('attentes', say('waits'), `<ul class="po-attentes">${row.waits.map(one => wait({ ...one, row }, false)).join('')}</ul>${cut(row.more ?? 0)}`) : ''}
      ${row.count ? block('sessions', say('sessionsTitle'), `<ul class="po-sessions">${row.sessions.map(session).join('')}</ul>${row.count > row.sessions.length ? `<p class="po-note">${say('shown', { n: row.sessions.length })}</p>` : ''}${row.sessions.some(one => one.state === 'unknown') ? `<p class="po-note">${say('unknownWhy')}</p>` : ''}${missing()}`, `<span class="po-n">${count(row.count)}</span>`) : ''}${decisions(row.decisions ?? [], row.moreDecisions ?? 0)}</div>
      <div>${block('jour', say('day'), row.minutes ? `<p class="po-total"><b>${safe(spent(row))}</b></p>${bars(row, true)}<p class="po-reperes"><span>${safe(clock(S.since))}</span><span>${safe(clock(S.since + 43200000))}</span><span>${safe(clock(S.since + 86400000))}</span></p><p class="po-note">${say('measure')}${row.partial ? ' ' + say('partial') : ''}</p>` : `<p class="po-calme">${say('quietDay')}</p>`)}</div></div>`;

  // The questions of "pelote ask". Only a real click sends, and only what is on the screen. What was picked and written here stays until Pelote says that it is saved.
  const letters = ['A', 'B', 'C', 'D'], isAsk = name => /^ask-[0-9a-f]{24}$/.test(name), asked = name => S?.asks?.find(one => 'ask-' + one.id === name);
  const drafts = new Map(), pictures = new Map();
  const draft = one => {
    let mine = drafts.get(one.id);
    if (!mine) drafts.set(one.id, mine = { comment: '' });
    // Another question under the same name, or Pelote started again: what was picked was not for this one.
    if (mine.token !== one.token && !mine.status?.startsWith('send')) { if (mine.token) { mine.option = undefined; mine.status = 'changed'; } mine.token = one.token; }
    return mine;
  };
  const picture = (one, i) => pictures.get(`${one.token} ${i}`);
  // Small, on the card of a question. An image can be heavy: only for the first ones.
  const previewed = one => S.asks.indexOf(one) < 4;
  // "decode" also fails for a good image, when the browser has no room left for one more large one. So they go one after the other,
  // and a second look, which needs none of that room, has the last word.
  let turn = Promise.resolve();
  const prepare = (image, blob) => {
    const mine = turn.then(() => image.decode()).catch(async () => { (await createImageBitmap(blob)).close(); });
    // One that never ends does not hold the others for long.
    turn = Promise.race([mine.catch(() => {}), new Promise(done => setTimeout(done, 3000))]);
    return mine;
  };
  const load = async (one, i) => {
    const key = `${one.token} ${i}`;
    if (pictures.has(key)) return;
    pictures.set(key, {});
    try {
      const answer = await window.peloteOpen.image(one.id, i + 1);
      if (!answer.ok) pictures.set(key, { bad: true });
      else {
        const blob = await answer.blob(), url = URL.createObjectURL(blob), image = new Image();
        image.src = url;
        try { await prepare(image, blob); pictures.set(key, { url, wide: image.naturalWidth, tall: image.naturalHeight, high: image.naturalHeight > image.naturalWidth * 1.15 }); } catch { URL.revokeObjectURL(url); pictures.set(key, { bad: true }); }
      }
      if (page === 'ask-' + one.id || !isAsk(page)) dessine();
    } catch { pictures.delete(key); }  // Pelote is away: again at the next look.
  };
  const forget = () => {
    const live = new Set(S.asks?.map(one => one.token));
    // The receipt stays as long as the person looks at it. Then its images leave the memory.
    for (const [id, mine] of drafts) if (page !== 'ask-' + id && mine.status === 'saved' && !live.has(mine.token)) drafts.delete(id);
    for (const [key, { url }] of pictures) if (!live.has(key.split(' ')[0]) && ![...drafts.values()].some(mine => ['sending', 'saved'].includes(mine.status) && mine.token === key.split(' ')[0])) { if (url) URL.revokeObjectURL(url); pictures.delete(key); }
  };
  const face = (one, i, alone = false) => {
    const { image, text, alt } = one.options[i], seen = image === undefined ? undefined : picture(one, i);
    return image === undefined ? `<span class="po-mots" dir="auto" ${alone ? '' : `id="po-t-${letters[i]}"`}>${safe(text)}</span>` : seen?.url ? `<img src="${seen.url}" alt="${safe(alt || (alone ? image : ''))}"${alt && !alone ? ` id="po-d-${letters[i]}"` : ''}>` : `<span class="po-sans">${say(seen?.bad ? 'askUnseen' : 'askLoading')}</span>`;
  };
  const ready = (one, option) => option === 'none' || shows(one, letters.indexOf(option));
  const shows = (one, i) => one.options[i].image === undefined || Boolean(picture(one, i)?.url);
  const home = `<button type="button" class="b" data-p="">`;
  // The title of a question, before and after the answer: where the keyboard and a screen reader start again.
  const title1 = 'id="po-demande" tabindex="-1"', signs = text => [...text.trim()].length, most = 1000, soon = 800;
  // Nothing is cut: the field takes more than what can be sent, and says by how much.
  const comment = mine => { const n = signs(mine.comment); return n > most ? say('askLong', { n: n - most }) : n > soon ? say('askLeft', { n: most - n }) : ''; };
  const askView = name => {
    const one = asked(name), mine = drafts.get(name.slice(4));
    if (mine?.status === 'saved') return `${head(mine.option === 'none' ? say('askNoneSaved') : say('askSaved', { t: mine.option }), say(S.only === mine.one.id ? 'askDemoWhy' : 'askSavedWhy'), title1)}<div class="po-demande" data-brut data-k="po-fin"><p class="po-note" dir="auto">${safe(mine.one.question)}</p>
      ${mine.option === 'none' ? '' : `<div class="po-pris">${face(mine.one, letters.indexOf(mine.option), true)}</div>`}${mine.comment.trim() ? `<p class="po-texte" dir="auto">${safe(mine.comment.trim())}</p>` : ''}${S.only === mine.one.id ? '' : `<p>${home}${say('home')}</button></p>`}</div>`;
    if (!one || ['answered', 'over'].includes(mine?.status)) return `${head(say('askOver'), say(mine?.status === 'answered' ? 'askTaken' : 'askOverWhy'), title1)}<div class="po-demande" data-brut data-k="po-fin">${mine?.comment.trim() ? `<p class="po-note">${say('askWrote')}</p><p class="po-texte" dir="auto">${safe(mine.comment.trim())}</p>` : ''}<p>${home}${say('home')}</button></p></div>`;
    const now = draft(one), sending = now.status === 'sending', high = one.options.every((option, i) => picture(one, i)?.high), words = one.options.every(option => option.image === undefined);
    one.options.forEach((option, i) => { if (option.image !== undefined) load(one, i); });
    // Once Pelote is away, its address is too: a new one comes with the next "pelote open", and this page can send nothing more.
    const long = signs(now.comment) > most, status = sending ? 'askSending' : stopped ? 'askGone' : now.status === 'changed' ? 'askChanged' : now.status === 'full' ? 'askDisk' : now.status === 'failed' ? 'askFailed' : now.option ? now.option === 'none' ? 'askNoneOnce' : 'askOnce' : 'askFirst';
    return `<div class="tete po-entete" data-brut><div><h1 ${title1} dir="auto" data-fil="${safe(one.project)}" ${one.question.length > 90 ? 'data-long' : ''}>${safe(one.question)}</h1>${one.context ? `<p class="po-contexte" id="po-contexte">${S.only === one.id ? '' : `<b>${say('askSays')}</b> `}<span dir="auto">${safe(one.context)}</span></p>` : ''}</div><p class="sous"><b>${safe(one.project)}</b> · ${Date.now() - one.at < 60000 ? say('fresh') : say('since', { t: lasts(Date.now() - one.at) })}${S.only === one.id ? '' : ` · ${say('askBy')}`}</p></div>${notes()}
      <div class="po-demande" data-brut data-k="po-${one.token}"><div class="po-choix" role="radiogroup" aria-labelledby="po-demande" ${one.context ? 'aria-describedby="po-contexte" ' : ''}data-n="${one.options.length}" data-forme="${words ? 'mots' : high ? 'haut' : 'large'}">${one.options.map((option, i) => {
        const letter = letters[i];
        return `<div class="po-un" data-k="po-${letter}"><label><span class="po-vue">${face(one, i)}</span><span class="po-nom-choix"><input type="radio" name="po-choix" value="${letter}" aria-labelledby="po-l-${letter} po-t-${letter}" ${option.alt && shows(one, i) ? `aria-describedby="po-d-${letter}" ` : ''}${now.option === letter ? 'checked' : ''} ${!shows(one, i) || sending ? 'disabled' : ''}><b id="po-l-${letter}">${letter}</b>${option.image === undefined ? '' : ` <span id="po-t-${letter}" dir="auto">${safe(option.image)}</span>`}</span></label>${option.image !== undefined && shows(one, i) ? `<button type="button" class="po-loupe" data-po-loupe="${i}" aria-label="${say('askZoom')} ${letter}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></button>` : ''}</div>`;
      }).join('')}<label class="po-aucune" data-k="po-none"><span class="po-nom-choix"><input type="radio" name="po-choix" value="none" aria-labelledby="po-t-none" ${now.option === 'none' ? 'checked' : ''} ${sending ? 'disabled' : ''}><span id="po-t-none">${say('askNone')}</span></span></label></div>
      <div class="po-envoi" data-k="po-envoi"><label for="po-mot">${say('askNote')}</label><textarea id="po-mot" rows="2" dir="auto" aria-describedby="po-reste" ${long ? 'aria-invalid="true" ' : ''}${sending ? 'readonly' : ''}>${safe(now.comment)}</textarea>
        <p class="po-note" role="status" ${stopped || long || ['changed', 'failed', 'full'].includes(now.status) ? 'data-grave' : ''}>${long && !stopped && !sending ? '' : say(status)} <span id="po-reste">${comment(now)}</span></p><button type="button" class="b" data-po-envoi="${one.id}" ${!now.option || sending || stopped || long ? 'disabled' : ''}>${now.option === 'none' ? say('askNoneSend') : now.option ? say('askSendOne', { t: now.option }) : say('askSend')}</button></div></div>`;
  };
  // The same image, as large as the window, or at its own size. It only shows: nothing is picked or sent from there.
  // A whole page in one screenshot would be a thin line in the window: it opens at its own size, and it is read by scrolling.
  let enlarged;
  const enlarge = (one, i) => {
    const large = document.createElement('dialog'), letter = letters[i], { image, alt } = one.options[i], { url, wide, tall } = picture(one, i), long = tall > wide * 2.5 ? 'haut' : wide > tall * 3.5 ? 'large' : '';
    large.id = 'po-grand';
    large.dataset.brut = '';
    large.dataset.taille = long ? 'vraie' : 'fenetre';
    if (long) large.dataset.long = long;
    large.setAttribute('aria-label', `${letter} ${image}`);
    const more = long || wide > innerWidth || tall > innerHeight - 60;
    large.innerHTML = `<p><b>${letter}</b> <span class="po-dit-image" dir="auto">${safe(alt ? `${image} · ${alt}` : image)}</span>${more ? `<button type="button" class="b" data-po-taille><i>${say('askFull')}</i><i>${say('askFit')}</i></button>` : ''}<button type="button" class="b">${say('askZoomEnd')}</button></p><div tabindex="0" role="group" aria-label="${letter}" ${long ? 'autofocus' : ''}><img src="${url}" alt="${safe(alt || image)}"></div>`;
    large.addEventListener('click', event => {
      // On the image itself, a click changes nothing when there is nothing more to see. Around it, and on the button, it closes.
      if (event.target.closest?.('[data-po-taille]') || more && event.target.closest?.('img')) large.dataset.taille = large.dataset.taille === 'vraie' ? 'fenetre' : 'vraie';
      else if (!event.target.closest?.('img,.po-dit-image')) large.close();
    });
    large.addEventListener('close', () => { large.remove(); enlarged = undefined; });
    document.body.append(large);
    enlarged = { large, name: 'ask-' + one.id, token: one.token };
    large.showModal();
  };
  const send = async one => {
    const mine = drafts.get(one.id), { option, comment } = mine;
    if (!option || mine.status === 'sending' || stopped || signs(comment) > most || !ready(one, option)) return;
    mine.status = 'sending';
    dessine();
    try {
      const answer = await window.peloteOpen.choose({ ask: one.id, token: one.token, option, comment: comment.trim() });
      if (answer.status === 200) Object.assign(mine, { status: 'saved', one });
      else if (answer.status === 409) mine.status = (await answer.json()).status;  // 'answered' or 'changed'
      else mine.status = answer.status === 410 ? 'over' : answer.status === 507 ? 'full' : 'failed';
    } catch { mine.status = 'failed'; }
    if (mine.status === 'changed') mine.option = undefined;
    await ask();  // Also says so when Pelote is gone, or started again at another address.
    dessine();
    if (page !== 'ask-' + one.id) return;
    // The button was off for a moment, or is gone: the keyboard and a screen reader start again where there is something to do or to read.
    if (['failed', 'full'].includes(mine.status)) document.querySelector('[data-po-envoi]')?.focus();
    else { document.getElementById('po-demande')?.focus({ preventScroll: true }); scrollTo(0, 0); }
  };

  const settingsBefore = V.reglages;
  const settingsView = () => {
    // The look, the colour, the mascot and the language come from the page itself: they act in this browser only.
    const kept = document.createElement('template');
    kept.innerHTML = settingsBefore();
    const look = kept.content.querySelector('[data-k="reg-app"]');
    for (const row of look?.querySelectorAll('.reg-c') ?? []) if (!row.childElementCount) row.closest('.reg-l').remove();
    return `${head(say('settings'))}${notes()}<div class="po-accueil"><div class="reg po-reg"><div>${look?.outerHTML ?? ''}</div></div><div data-brut>${block('lit', say('reads'), `<p>${option(say('promise'))}</p>${folders()}${missing()}${S.lost ? `<p class="po-note">${say('lost', { n: S.lost })}</p>` : ''}`)}${block('ecoute', say('listen'), listening())}${notices()}</div></div>`;
  };

  for (const name of Object.keys(V)) delete V[name];
  Object.assign(V, { '': homeView, projets: projectsView, reglages: settingsView });
  for (const name of Object.keys(ecrans)) delete ecrans[name];
  Object.assign(ecrans, { '': ['jour', ''], projets: ['projets', ''], reglages: ['reglages', ''] });

  menus = () => {
    Object.assign(ecrans, { '': ['jour', tr('home')], projets: ['projets', tr('projects')], reglages: ['reglages', tr('settings')] });
    const tabs = S.projects.length ? ['', 'projets', 'reglages'] : ['', 'reglages'];
    const n = sure(), badge = name => !name && n ? `<span class="nb">${n}</span>` : '<span></span>';
    const item = (name, tab = '') => `<button type="button" data-p="${name}" ${tab} ${(tab && project(page) ? 'projets' : isAsk(page) ? '' : page) === name ? 'aria-current="page"' : ''}>${ic(ecrans[name][0])}${safe(ecrans[name][1])}${badge(name)}</button>`;
    const mark = `<button type="button" class="mel" data-p="" aria-label="Pelote · ${say('home')}">${CHAT.menu || ''}<span>pelote</span></button>`;
    rendre($('#nav'), `${mark}<button id="en-replier" aria-label="${say('menu')}" aria-controls="nav" type="button">${ic('ga')}</button>
      ${S.projects.length ? `<button type="button" data-cher aria-label="${say('find')}">${ic('loupe')}${say('find')}<kbd>${/Mac/.test(navigator.platform) ? '⌘K' : ''}</kbd></button>` : ''}
      ${tabs.map(name => item(name)).join('')}${S.projects.length ? `<h2><button data-liste type="button">${say('recent')} ${ic('dr')}</button></h2>` : ''}
      ${S.projects.slice(0, 12).map(row => `<button type="button" data-p="${row.id}" title="${safe(row.name + (row.twin ? ` (${row.twin})` : ''))}" ${page === row.id ? 'aria-current="page"' : ''}>${tuile({ id: row.id }, 'p')}<span>${safe(row.name)}${row.twin ? ` <span class="po-jumeau">${safe(row.twin)}</span>` : ''}</span><small>${row.state === 'waiting' ? '<span class="po-point" data-etat="attend"></span>' : row.state === 'active' ? '<span class="po-point" data-etat="actif"></span>' : row.last ? safe(age(row.last)) : ''}</small></button>`).join('')}`);
    rendre($('#ir-marque'), mark);
    rendre($('#tab'), tabs.map(name => item(name, 'data-tab data-brut')).join(''));
    // Once the page lost Pelote, a count would be the one of before.
    document.title = (stopped ? '(?) ' : n ? `(${n}) ` : S.hooks.doubt || S.hooks.unreadable ? '(?) ' : '') + 'Pelote';
  };

  let shown = null;
  // Only one way to draw and one way to move: those of the demo also look after teams, images and machines.
  dessine = () => {
    if (!S) return;
    if (!(page in V) && !project(page) && !isAsk(page)) page = '';
    menus();
    forget();
    if (enlarged && (page !== enlarged.name || asked(page)?.token !== enlarged.token)) enlarged.large.close();
    rendre(m, isAsk(page) ? askView(page) : project(page) ? projectView(project(page)) : V[page](), shown !== page);
    shown = page;
    const input = document.getElementById('po-q');
    if (input && input.value !== wanted) input.value = wanted;
  };
  va = (name, _event, back) => {
    if (!(name in V) && !project(name) && !isAsk(name)) name = '';
    copied = '';
    if (name === page && !back) return scrollTo(0, 0);
    haut[page] = scrollY;
    page = name;
    if (!back) history.pushState(null, '', name ? '#' + name : location.pathname);
    dessine();
    scrollTo(0, back ? haut[name] || 0 : 0);
    // A screen reader starts with the question, and no choice is put forward.
    if (isAsk(name)) document.getElementById('po-demande')?.focus({ preventScroll: true });
  };
  const search = () => { if (!S?.projects.length) return; if (page !== 'projets') va('projets'); document.getElementById('po-q')?.focus(); };

  // Before every listener of the page: what they do for the demo has no source here.
  const own = event => event.stopImmediatePropagation();
  window.addEventListener('click', async event => {
    const at = selector => event.target.closest?.(selector);
    const go = at('[data-p]'), day = at('[data-ir-jour]'), choice = at('[data-po-filtre]');
    if (go) { own(event); va(go.dataset.p); }
    else if (day) { own(event); va(day.dataset.irJour); }
    else if (at('[data-cher]')) { own(event); search(); }
    else if (choice) { own(event); filter = choice.dataset.poFiltre; dessine(); }
    else if (at('[data-po-envoi]')) {
      own(event);
      const one = asked('ask-' + at('[data-po-envoi]').dataset.poEnvoi);
      // Not a click that a script of the page made.
      if (one && event.isTrusted) send(one);
    } else if (at('[data-po-loupe]')) {
      own(event);
      const one = asked(page), i = Number(at('[data-po-loupe]').dataset.poLoupe);
      if (one && shows(one, i)) enlarge(one, i);
    } else if (at('.po-demande')) own(event);
    else if (at('[data-po-copie]')) {
      own(event);
      const what = at('[data-po-copie]').dataset.poCopie;
      try { await navigator.clipboard.writeText(orders[what]()); copied = [what, 'copied']; } catch {
        copied = [what, 'selected'];
        getSelection().selectAllChildren(document.getElementById('po-' + what));
      }
      dessine();
    }
  }, true);
  window.addEventListener('keydown', event => {
    if (event.target.closest?.('dialog,[popover]') || document.querySelector('dialog[open]')) return;
    const typing = event.target.matches?.('input,textarea,select');
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' || event.key === '/' && !typing) { event.preventDefault(); own(event); search(); }
    else if (!typing && !event.metaKey && !event.ctrlKey && !event.altKey && /^[0-9]$/.test(event.key)) own(event);
  }, true);
  // Nothing is received here: a file that is dropped or pasted is neither opened by the browser nor taken by the demo.
  for (const [type, from] of [['dragenter', 'dataTransfer'], ['dragover', 'dataTransfer'], ['drop', 'dataTransfer'], ['paste', 'clipboardData']]) window.addEventListener(type, event => {
    const data = event[from];
    if (!data?.files?.length && !Array.from(data?.types ?? []).includes('Files')) return;
    own(event);
    if (type === 'paste') return;  // Its text may still go to the search field.
    event.preventDefault();
    data.dropEffect = 'none';
  }, true);
  document.addEventListener('input', event => {
    if (event.target.id === 'po-q') { wanted = event.target.value; dessine(); }
    else if (event.target.id === 'po-mot' && asked(page)) {
      const mine = draft(asked(page)), before = comment(mine);
      mine.comment = event.target.value;
      if (comment(mine) !== before) dessine();
    }
  });
  document.addEventListener('change', event => {
    if (event.target.name !== 'po-choix' || !asked(page)) return;
    const mine = draft(asked(page));
    mine.option = event.target.value;
    mine.status = undefined;
    dessine();
  });

  // What the page of the demo needs to draw the landscape and the icons.
  const take = state => {
    S = state;
    stopped = false;
    D = { t: S.at / 1000, d0: S.since / 1000, pt: { t: S.at / 1000 }, toi: [], q: [], li: [], tv: [], rep: {}, vu: {}, notes: {},
      p: S.projects.map(row => ({ id: row.id, n: row.name + (row.twin ? ` (${row.twin})` : ''), c: '#0055c8', sig: (row.last ?? 0) / 1000, act: row.day, now: [], nv: [], ev: [], img: [] })) };
  };
  const chosen = () => { const text = String(getSelection()); return text && document.activeElement?.id !== 'po-q'; };
  // A selection is kept while only the times change. It never hides a wait that came, or one that is over.
  const calls = () => JSON.stringify([stopped, sure(), waiting().map(one => [one.id, one.quiet]), S.asks?.map(one => one.token), S.hooks]);
  let timer, drawn;
  // "demo --ask" ends with its answer: once the page heard that nothing waits any more, there is nothing more to ask.
  const ended = () => S?.only && page === 'ask-' + S.only && drafts.get(S.only)?.status === 'saved' && !asked(page);
  // Said to a screen reader when a choice comes, or when the one under the eyes ends: nothing else tells that the page has changed.
  const told = document.createElement('p');
  told.id = 'po-dit';
  told.dataset.brut = '';
  told.setAttribute('role', 'status');
  document.body.append(told);
  const ask = async () => {
    clearTimeout(timer);
    if (ended()) { timer = setTimeout(ask, 1000); return; }
    try {
      const answer = await window.peloteOpen.ask();
      if (!answer.ok) throw new Error(String(answer.status));
      const state = await answer.json(), first = !S, before = S?.asks?.map(one => one.token) ?? [], here = isAsk(page) && asked(page);
      take(state);
      const opens = first && !page && state.only && asked('ask-' + state.only);
      if (opens) page = 'ask-' + state.only;
      if (first || !chosen() && !document.hidden || calls() !== drawn) { dessine(); drawn = calls(); }
      const fresh = first ? [] : S.asks?.filter(one => !before.includes(one.token) && 'ask-' + one.id !== page) ?? [];
      const ends = here && !asked(page) && !['sending', 'saved', 'answered'].includes(drafts.get(here.id)?.status);
      if (ends) told.textContent = tr('askOver');
      else if (fresh.length) told.textContent = `${tr('ask')} : ${fresh.map(one => one.project).join(', ')}`;
      if (opens || ends) document.getElementById('po-demande')?.focus({ preventScroll: true });
    } catch {
      if (S && !stopped) { stopped = true; dessine(); drawn = calls(); }
      else if (!S) rendre(m, `<p class="po-avis" data-brut data-avis="stop" role="status">${say('gone')}</p>`);
    }
    clearTimeout(timer);
    // Behind another tab, the count in the title still follows, less often.
    timer = setTimeout(ask, document.hidden ? 15000 : S?.reading ? 800 : 4000);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
  lit = frais = () => Promise.resolve();
  pose1 = entre = reveil = () => Promise.resolve();
  // The form that writes to a team has nobody to write to.
  ecris = () => {};
  document.getElementById('ecr').remove();
  document.querySelector('#ir-palette .ir-layout')?.remove();
  for (const id of ['nav', 'tab', 'ir-marque']) document.getElementById(id).dataset.brut = '';
  ask();
})();
