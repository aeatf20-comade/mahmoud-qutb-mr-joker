document.addEventListener('DOMContentLoaded', () => {
    const noteForm = document.getElementById('noteForm');
    const noteIdInput = document.getElementById('noteId');
    const noteTitleInput = document.getElementById('noteTitle');
    const noteBodyInput = document.getElementById('noteBody');
    const notesContainer = document.getElementById('notesContainer');
    const searchInput = document.getElementById('searchInput');

    let notes = JSON.parse(localStorage.getItem('notes_pro_data')) || [];

    function saveNotes() {
        localStorage.setItem('notes_pro_data', JSON.stringify(notes));
    }

    function renderNotes(filter = '') {
        notesContainer.innerHTML = '';
        const filteredNotes = notes.filter(note => 
            note.title.toLowerCase().includes(filter.toLowerCase()) || 
            note.body.toLowerCase().includes(filter.toLowerCase())
        );

        if (filteredNotes.length === 0) {
            notesContainer.innerHTML = '<p style="color: var(--muted); text-align: center; grid-column: 1/-1;">مافيش ملاحظات مضافة لحد دلوقتي.</p>';
            return;
        }

        filteredNotes.forEach(note => {
            const card = document.createElement('div');
            card.className = 'note-card';
            card.innerHTML = `
                <div>
                    <h3>${escapeHTML(note.title)}</h3>
                    <p>${escapeHTML(note.body)}</p>
                </div>
                <div class="note-actions">
                    <button class="btn-edit" onclick="window.editNote('${note.id}')">تعديل</button>
                    <button class="btn-delete" onclick="window.deleteNote('${note.id}')">حذف</button>
                </div>
            `;
            notesContainer.appendChild(card);
        });
    }

    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag));
    }

    noteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = noteIdInput.value;
        const title = noteTitleInput.value.trim();
        const body = noteBodyInput.value.trim();

        if (!title || !body) return;

        if (id) {
            notes = notes.map(note => note.id === id ? { ...note, title, body } : note);
        } else {
            const newNote = {
                id: Date.now().toString(),
                title,
                body
            };
            notes.unshift(newNote);
        }

        saveNotes();
        noteForm.reset();
        noteIdInput.value = '';
        renderNotes();
    });

    window.editNote = function(id) {
        const note = notes.find(n => n.id === id);
        if (note) {
            noteIdInput.value = note.id;
            noteTitleInput.value = note.title;
            noteBodyInput.value = note.body;
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    window.deleteNote = function(id) {
        notes = notes.filter(n => n.id !== id);
        saveNotes();
        renderNotes(searchInput.value);
    };

    searchInput.addEventListener('input', (e) => {
        renderNotes(e.target.value);
    });

    renderNotes();
});