document.addEventListener('DOMContentLoaded', () => {
    const noteForm = document.getElementById('noteForm');
    const noteIdInput = document.getElementById('noteId');
    const noteTitleInput = document.getElementById('noteTitle');
    const noteContentInput = document.getElementById('noteContent');
    const searchInput = document.getElementById('searchInput');

    let notes = JSON.parse(localStorage.getItem('notes_pro_data')) || [];

    function saveNotes() {
        localStorage.setItem('notes_pro_data', JSON.stringify(notes));
    }

    function renderNotes(filter = '') {
        const container = document.getElementById('notesContainer');
        container.innerHTML = '';
        
        const filteredNotes = notes.filter(note => 
            note.title.toLowerCase().includes(filter.toLowerCase()) || 
            note.content.toLowerCase().includes(filter.toLowerCase())
        );

        if (filteredNotes.length === 0) {
            container.innerHTML = '<p style="color: var(--muted); grid-column: 1/-1; text-align: center;">لا توجد ملاحظات مطابقة.</p>';
            return;
        }

        filteredNotes.forEach(note => {
            const card = document.createElement('div');
            card.className = 'note-card';
            card.innerHTML = `
                <div>
                    <h3>${escapeHtml(note.title)}</h3>
                    <p>${escapeHtml(note.content)}</p>
                </div>
                <div class="note-actions">
                    <button class="btn-edit" onclick="window.editNote('${note.id}')">تعديل</button>
                    <button class="btn-delete" onclick="window.deleteNote('${note.id}')">حذف</button>
                </div>
            `;
            container.appendChild(card);
        });
    }

    function escapeHtml(str) {
        return str.replace(/[&<>'"]/g, s => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        }[s]));
    }

    noteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = noteIdInput.value;
        const title = noteTitleInput.value.trim();
        const content = noteContentInput.value.trim();

        if (!title || !content) return;

        if (id) {
            notes = notes.map(note => note.id === id ? { ...note, title, content } : note);
        } else {
            const newNote = {
                id: Date.now().toString(),
                title,
                content
            };
            notes.push(newNote);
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
            noteContentInput.value = note.content;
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