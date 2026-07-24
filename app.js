import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// --- CREDENCIAIS DO FIREBASE ---
const firebaseConfig = {
    apiKey: "AIzaSyDDDKdavmHUH0yXLw4beRPrwAju4-esd2Y",
    authDomain: "gestao-mapas-de-sala.firebaseapp.com",
    projectId: "gestao-mapas-de-sala",
    storageBucket: "gestao-mapas-de-sala.firebasestorage.app",
    messagingSenderId: "47601303212",
    appId: "1:47601303212:web:752455ac8fbd9f53522909"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

document.addEventListener('DOMContentLoaded', () => {
  // Elementos da Interface
  const loginScreen = document.getElementById('login-screen');
  const appScreen = document.getElementById('app-screen');
  const btnGoogleLogin = document.getElementById('btn-google-login');
  const btnLogout = document.getElementById('btn-logout');
  const userEmailDisplay = document.getElementById('user-email');
  const loginError = document.getElementById('login-error');

  const escolaSelect = document.getElementById('escola-select');
  const turmaSelect = document.getElementById('turma-select');
  const btnLoadTurma = document.getElementById('btn-load-turma');
  const btnPrintMapa = document.getElementById('btn-print-mapa');
  const btnSaveMapa = document.getElementById('btn-save-mapa');
  const printHeader = document.getElementById('print-header'); 
  
  const cadEscolaInput = document.getElementById('cad-escola-input');
  const cadTurmaInput = document.getElementById('cad-turma-input');
  const cadNomesTextarea = document.getElementById('cad-nomes-textarea');
  const btnCadastrarTurma = document.getElementById('btn-cadastrar-turma');
  const cadStatus = document.getElementById('cad-status');

  const studentsPool = document.getElementById('students-pool');
  const seatingGrid = document.getElementById('seating-grid');
  const btnShuffle = document.getElementById('btn-shuffle');
  const btnResetMapa = document.getElementById('btn-reset-mapa');

  const doorIndicator = document.getElementById('door-indicator');
  const deskIndicator = document.getElementById('teacher-desk-indicator');
  const blackboard = document.getElementById('blackboard-btn');

  // Gerenciador de Alunos (Modal)
  const btnManageStudents = document.getElementById('btn-manage-students');
  const managerModal = document.getElementById('manager-modal');
  const btnCloseManager = document.getElementById('btn-close-manager');
  const studentListContainer = document.getElementById('student-list-container');
  const newStudentInput = document.getElementById('new-student-input');
  const btnAddStudent = document.getElementById('btn-add-student');

  const legendInputs = [
    document.getElementById('legenda-cor-1'),
    document.getElementById('legenda-cor-2'),
    document.getElementById('legenda-cor-3'),
    document.getElementById('legenda-cor-4'),
    document.getElementById('legenda-cor-5'),
    document.getElementById('legenda-cor-6')
  ];

  let currentUser = null;
  let currentData = {}; // Guarda todo o banco de dados do professor em memória

  function formatarNomeCurto(nomeCompleto) {
    const partes = nomeCompleto.trim().split(/\s+/);
    if (partes.length <= 2) return nomeCompleto;
    return `${partes[0]} ${partes[partes.length - 1]}`;
  }

  function ordenarPool() {
    const cards = Array.from(studentsPool.querySelectorAll('.student-card'));
    cards.sort((a, b) => a.dataset.nome.localeCompare(b.dataset.nome));
    studentsPool.innerHTML = '';
    cards.forEach(card => studentsPool.appendChild(card));
  }

  // --- LOGIN E AUTENTICAÇÃO ---
  btnGoogleLogin.addEventListener('click', async () => {
    try {
      loginError.textContent = '';
      const result = await signInWithPopup(auth, provider);
      if (!result.user.email.endsWith('@escola.pr.gov.br')) {
        await signOut(auth);
        loginError.textContent = 'Acesso permitido apenas para e-mails @escola.pr.gov.br';
      }
    } catch (err) {
      loginError.textContent = 'Erro ao realizar login: ' + err.message;
    }
  });

  btnLogout.addEventListener('click', () => signOut(auth));

  onAuthStateChanged(auth, async (user) => {
    if (user && user.email.endsWith('@escola.pr.gov.br')) {
      currentUser = user;
      userEmailDisplay.textContent = user.email;
      loginScreen.classList.add('hidden');
      appScreen.classList.remove('hidden');
      buildGrid();
      await carregarDadosDoBanco();
    } else {
      currentUser = null;
      loginScreen.classList.remove('hidden');
      appScreen.classList.add('hidden');
    }
  });

  // --- MONTAGEM DA GRADE ---
  function buildGrid() {
    seatingGrid.innerHTML = '';
    for (let i = 1; i <= 42; i++) {
      const desk = document.createElement('div');
      desk.className = 'desk-slot';
      desk.dataset.deskId = `slot-${i}`;
      desk.innerHTML = `<span class="watermark-label">🪑 Carteira Vazia</span>`;
      desk.addEventListener('dragover', e => e.preventDefault());
      desk.addEventListener('drop', handleDropOnDesk);
      seatingGrid.appendChild(desk);
    }
  }

  if (blackboard) {
    blackboard.addEventListener('click', () => {
      const parent = blackboard.parentElement;
      if (doorIndicator && deskIndicator && parent) {
        if (parent.firstElementChild === doorIndicator) {
          parent.insertBefore(deskIndicator, parent.firstElementChild);
          parent.appendChild(doorIndicator);
        } else {
          parent.insertBefore(doorIndicator, parent.firstElementChild);
          parent.appendChild(deskIndicator);
        }
      }
    });
  }

  if (btnPrintMapa) {
    btnPrintMapa.addEventListener('click', () => window.print());
  }

  // --- NAVEGAÇÃO DE ESCOLAS E TURMAS ---
  async function carregarDadosDoBanco() {
    if (!currentUser) return;
    try {
      const docRef = doc(db, 'professores', currentUser.uid);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        currentData = docSnap.data();
        
        // MIGRAÇÃO AUTOMÁTICA: Se tem turmas velhas sem escola, joga para uma categoria base
        if (currentData.turmas && !currentData.escolas) {
          currentData.escolas = { "ESCOLA NÃO INFORMADA": currentData.turmas };
          delete currentData.turmas;
          await setDoc(docRef, currentData); // Atualiza no banco
        }
      } else {
        currentData = { escolas: {} };
      }
      atualizarSelectEscola();
    } catch (err) {
      console.error('Erro ao buscar dados:', err);
    }
  }

  function atualizarSelectEscola() {
    escolaSelect.innerHTML = '';
    const escolas = Object.keys(currentData.escolas || {}).sort();
    
    if (escolas.length === 0) {
      escolaSelect.innerHTML = '<option value="">Nenhuma escola cadastrada</option>';
      turmaSelect.innerHTML = '<option value="">Nenhuma turma</option>';
      return;
    }

    escolas.forEach(esc => {
      escolaSelect.appendChild(new Option(esc, esc));
    });
    
    atualizarSelectTurma();
  }

  escolaSelect.addEventListener('change', atualizarSelectTurma);

  function atualizarSelectTurma() {
    turmaSelect.innerHTML = '';
    const escolaAtual = escolaSelect.value;
    
    if (!escolaAtual || !currentData.escolas[escolaAtual]) return;

    const turmas = Object.keys(currentData.escolas[escolaAtual]).sort();
    
    if (turmas.length === 0) {
      turmaSelect.innerHTML = '<option value="">Nenhuma turma</option>';
      return;
    }

    turmas.forEach(t => {
      turmaSelect.appendChild(new Option(`Turma ${t}`, t));
    });

    carregarTurmaSelecionada();
  }

  btnLoadTurma.addEventListener('click', carregarTurmaSelecionada);
  turmaSelect.addEventListener('change', carregarTurmaSelecionada);

  function carregarTurmaSelecionada() {
    const escola = escolaSelect.value;
    const turma = turmaSelect.value;
    if (!escola || !turma) return;

    if (printHeader) {
      printHeader.innerHTML = `
        <h2>${escola}</h2>
        <h3>Mapa de Sala - Turma: ${turma}</h3>
        <p>Data: ${new Date().toLocaleDateString('pt-BR')}</p>
      `;
    }

    const dadosTurma = currentData.escolas[escola][turma];
    renderizarAlunosEMapa(dadosTurma.alunos, dadosTurma.mapa || {}, dadosTurma.legendas || {});
  }

  // --- CADASTRO DE TURMAS COM ESCOLA ---
  btnCadastrarTurma.addEventListener('click', async () => {
    const escolaNome = cadEscolaInput.value.trim().toUpperCase() || "GERAL";
    const turmaNome = cadTurmaInput.value.trim().toUpperCase();
    const textoNomes = cadNomesTextarea.value.trim();

    if (!turmaNome || !textoNomes) {
      cadStatus.textContent = '⚠️ Preencha a turma e a lista de alunos.';
      cadStatus.style.color = 'red';
      return;
    }

    // O "Set" aqui remove qualquer aluno duplicado instantaneamente
    const listaLimpa = textoNomes
      .split('\n')
      .map(n => formatarNomeCurto(n))
      .filter(n => n.length > 0);
    const alunosUnicos = [...new Set(listaLimpa)];
    
    try {
      if (!currentData.escolas) currentData.escolas = {};
      if (!currentData.escolas[escolaNome]) currentData.escolas[escolaNome] = {};

      currentData.escolas[escolaNome][turmaNome] = {
        alunos: alunosUnicos,
        mapa: currentData.escolas[escolaNome][turmaNome]?.mapa || {},
        legendas: currentData.escolas[escolaNome][turmaNome]?.legendas || {}
      };

      const docRef = doc(db, 'professores', currentUser.uid);
      await setDoc(docRef, currentData, { merge: true });
      
      cadStatus.textContent = `✅ Turma salva!`;
      cadStatus.style.color = 'green';
      cadTurmaInput.value = '';
      cadNomesTextarea.value = '';

      atualizarSelectEscola();
      escolaSelect.value = escolaNome;
      atualizarSelectTurma();
      turmaSelect.value = turmaNome;
      carregarTurmaSelecionada();
    } catch (err) {
      cadStatus.textContent = 'Erro: ' + err.message;
      cadStatus.style.color = 'red';
    }
  });

  // --- RENDERIZAÇÃO DOS ALUNOS ---
  function renderizarAlunosEMapa(todosAlunos, mapaSalvo, legendasSalvas) {
    buildGrid();
    studentsPool.innerHTML = '';

    legendInputs.forEach((input, index) => {
      const corKey = `cor-${index + 1}`;
      input.value = legendasSalvas[corKey] || `Grupo ${index + 1}`;
    });

    // Remove qualquer rastro de duplicação que já estava no banco
    const alunosFiltrados = [...new Set(todosAlunos)];
    const alunosAlocados = Object.values(mapaSalvo).map(item => typeof item === 'string' ? item : item.nome);

    Object.keys(mapaSalvo).forEach(deskId => {
      const slot = seatingGrid.querySelector(`[data-desk-id="${deskId}"]`);
      if (slot) {
        const item = mapaSalvo[deskId];
        const nomeAluno = typeof item === 'string' ? item : item.nome;
        const corCard = typeof item === 'object' ? item.cor : '';
        const card = criarCardAluno(nomeAluno, corCard);
        slot.appendChild(card);
      }
    });

    alunosFiltrados.forEach(nome => {
      if (!alunosAlocados.includes(nome)) {
        studentsPool.appendChild(criarCardAluno(nome));
      }
    });

    ordenarPool();
  }

  function criarCardAluno(nome, cor = '') {
    const card = document.createElement('div');
    card.className = 'student-card';
    if (cor) {
      card.dataset.cor = cor;
      card.classList.add(cor);
    }
    card.draggable = true;
    card.dataset.nome = nome;

    card.innerHTML = `
      <span class="card-name" title="${nome}">${nome}</span>
      <button class="color-picker-btn" title="Alternar Cor">🎨</button>
      <button class="btn-excluir" title="Remover da carteira">X</button>
    `;

    const btnExcluir = card.querySelector('.btn-excluir');
    btnExcluir.addEventListener('click', (e) => {
      e.stopPropagation();
      studentsPool.appendChild(card); // O CSS cuida de esconder o X na lista
      ordenarPool();
    });

    const colorBtn = card.querySelector('.color-picker-btn');
    colorBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const classesCores = ['', 'cor-1', 'cor-2', 'cor-3', 'cor-4', 'cor-5', 'cor-6'];
      let idxAtual = classesCores.indexOf(card.dataset.cor || '');
      if (idxAtual === -1) idxAtual = 0;
      let proximaCor = classesCores[(idxAtual + 1) % classesCores.length];
      
      if (card.dataset.cor) card.classList.remove(card.dataset.cor);
      if (proximaCor) card.classList.add(proximaCor);
      card.dataset.cor = proximaCor;
    });

    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', nome);
      card.classList.add('dragging');
    });

    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    return card;
  }

  // --- EVENTOS DRAG AND DROP ---
  studentsPool.addEventListener('dragover', e => e.preventDefault());
  studentsPool.addEventListener('drop', e => {
    e.preventDefault();
    const nome = e.dataTransfer.getData('text/plain');
    const cardExistente = document.querySelector(`.student-card[data-nome="${CSS.escape(nome)}"]`);
    if (cardExistente) {
      studentsPool.appendChild(cardExistente);
      ordenarPool();
    }
  });

  function handleDropOnDesk(e) {
    e.preventDefault();
    const deskSlot = e.currentTarget;
    if (deskSlot.querySelector('.student-card')) return;
    const nome = e.dataTransfer.getData('text/plain');
    const cardExistente = document.querySelector(`.student-card[data-nome="${CSS.escape(nome)}"]`);
    if (cardExistente) {
      deskSlot.appendChild(cardExistente);
    }
  }

  // --- BOTÕES DE SORTEIO / LIMPAR / SALVAR MAPA ---
  btnShuffle.addEventListener('click', () => {
    const cards = Array.from(studentsPool.querySelectorAll('.student-card'));
    const slotsVazios = Array.from(seatingGrid.querySelectorAll('.desk-slot')).filter(s => !s.querySelector('.student-card'));
    cards.sort(() => Math.random() - 0.5);
    slotsVazios.sort(() => Math.random() - 0.5);
    const limite = Math.min(cards.length, slotsVazios.length);
    for (let i = 0; i < limite; i++) slotsVazios[i].appendChild(cards[i]);
  });

  btnResetMapa.addEventListener('click', () => {
    Array.from(seatingGrid.querySelectorAll('.student-card')).forEach(c => studentsPool.appendChild(c));
    ordenarPool();
  });

  btnSaveMapa.addEventListener('click', async () => {
    const escola = escolaSelect.value;
    const turma = turmaSelect.value;
    if (!escola || !turma) return alert('Nenhuma turma selecionada!');

    const legendas = {};
    legendInputs.forEach((input, index) => { legendas[`cor-${index + 1}`] = input.value; });

    const mapa = {};
    seatingGrid.querySelectorAll('.desk-slot').forEach(slot => {
      const card = slot.querySelector('.student-card');
      if (card) {
        mapa[slot.dataset.deskId] = { nome: card.dataset.nome, cor: card.dataset.cor || '' };
      }
    });

    try {
      currentData.escolas[escola][turma].mapa = mapa;
      currentData.escolas[escola][turma].legendas = legendas;
      await setDoc(doc(db, 'professores', currentUser.uid), currentData);
      alert('Mapa e legendas salvos!');
    } catch (err) {
      alert('Erro ao salvar: ' + err.message);
    }
  });

  // --- GERENCIADOR DE ALUNOS (MODAL) ---
  btnManageStudents.addEventListener('click', () => {
    const escola = escolaSelect.value;
    const turma = turmaSelect.value;
    if (!escola || !turma) return alert('Selecione uma turma para gerenciar!');
    
    renderListaGerenciamento();
    managerModal.classList.remove('hidden');
  });

  btnCloseManager.addEventListener('click', () => {
    managerModal.classList.add('hidden');
    carregarTurmaSelecionada(); // Atualiza mapa com as mudanças
  });

  function renderListaGerenciamento() {
    const escola = escolaSelect.value;
    const turma = turmaSelect.value;
    const alunos = currentData.escolas[escola][turma].alunos.sort();
    
    studentListContainer.innerHTML = '';
    
    if (alunos.length === 0) {
      studentListContainer.innerHTML = '<p style="text-align:center; color:#64748b;">Nenhum aluno cadastrado.</p>';
      return;
    }

    alunos.forEach(nome => {
      const item = document.createElement('div');
      item.className = 'student-list-item';
      item.innerHTML = `
        <span style="font-weight:600; color:#002b49;">${nome}</span>
        <button class="btn danger-outline" style="padding: 0.2rem 0.5rem;" title="Apagar da Turma">Lixeira</button>
      `;

      item.querySelector('button').addEventListener('click', async () => {
        if(confirm(`Excluir ${nome} definitivamente desta turma?`)) {
          // Remove da lista principal
          const novaLista = currentData.escolas[escola][turma].alunos.filter(a => a !== nome);
          currentData.escolas[escola][turma].alunos = novaLista;
          
          // Remove do mapa salvo, se estiver lá
          const mapaAtual = currentData.escolas[escola][turma].mapa || {};
          for (let slot in mapaAtual) {
            if (mapaAtual[slot].nome === nome || mapaAtual[slot] === nome) {
              delete mapaAtual[slot];
            }
          }
          
          // Salva no Firestore instantaneamente
          await setDoc(doc(db, 'professores', currentUser.uid), currentData);
          renderListaGerenciamento();
        }
      });
      studentListContainer.appendChild(item);
    });
  }

  btnAddStudent.addEventListener('click', async () => {
    const escola = escolaSelect.value;
    const turma = turmaSelect.value;
    const novoNome = formatarNomeCurto(newStudentInput.value.trim().toUpperCase());
    
    if (!novoNome) return;
    if (currentData.escolas[escola][turma].alunos.includes(novoNome)) {
      alert('Este aluno já existe na turma!');
      return;
    }

    currentData.escolas[escola][turma].alunos.push(novoNome);
    await setDoc(doc(db, 'professores', currentUser.uid), currentData);
    newStudentInput.value = '';
    renderListaGerenciamento();
  });
});
