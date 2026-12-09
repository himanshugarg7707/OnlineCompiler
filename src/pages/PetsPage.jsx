import { ArrowLeft, PawPrint, Plus, Trash2, Footprints, Heart, Eye, EyeOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import PetArt from '../components/PetArt';
import { createPetId, getPetName, getPetPreferences, MAX_PETS, PET_TYPES, petPositionKey } from '../services/petPreferences';
import '../components/CodingPet.css';
import './PetsPage.css';

export default function PetsPage() {
  const { state, handleUpdateConfig, navigateToPage } = useApp();
  const preferences = getPetPreferences(state.config?.codingPet);
  const { enabled, movement, typingReactions, runReactions, pets } = preferences;
  const visibleCount = enabled ? pets.filter((pet) => pet.visible).length : 0;
  const atLimit = pets.length >= MAX_PETS;

  const save = (updates) => handleUpdateConfig({ codingPet: { ...preferences, ...updates } });
  const updatePet = (id, updates) => save({
    pets: pets.map((pet) => pet.id === id ? { ...pet, ...updates } : pet),
  });

  const addPet = (type) => {
    if (atLimit) return;
    save({
      enabled: true,
      pets: [...pets, { id: createPetId(), type, name: PET_TYPES[type].name, visible: true }],
    });
  };

  const removePet = (id) => {
    save({ pets: pets.filter((pet) => pet.id !== id) });
    if (state.incognitoMode) return;
    try {
      localStorage.removeItem(petPositionKey(id));
    } catch {}
  };

  return (
    <div className="pets-page">
      <header className="pets-topbar">
        <button type="button" className="pets-button" onClick={() => navigateToPage('settings')}>
          <ArrowLeft size={16} /> Back to Settings
        </button>
        <span>Settings / Pets</span>
      </header>

      <main className="pets-content">
        <section className="pets-hero" aria-labelledby="pets-title">
          <div>
            <div className="pets-hero-icon"><PawPrint size={25} /></div>
            <h1 id="pets-title">Coding Pets</h1>
            <p>Keep companions nearby while you code. Double-click a pet or focus it and press Enter to open its coding tools and shared snippets.</p>
          </div>
          <div className="pets-hero-art" aria-hidden="true">
            <PetArt petType="fox" />
            <PetArt petType="rabbit" />
            <PetArt petType="penguin" />
          </div>
        </section>

        <div className="pets-settings-grid">
          <section className="pets-panel" aria-labelledby="my-pets">
            <div className="pets-panel-heading">
              <h2 id="my-pets"><Heart size={17} /> My pets</h2>
              <span>{visibleCount} visible</span>
            </div>
            {pets.length === 0 && <p className="pets-empty">Choose a companion from the pet library below.</p>}
            <ul className="pets-roster">
              {pets.map((pet, index) => (
                <li key={pet.id}>
                  <PetArt petType={pet.type} />
                  <div className="pets-pet-details">
                    <select
                      aria-label={`Pet ${index + 1} species`}
                      value={pet.type}
                      onChange={(event) => updatePet(pet.id, { type: event.target.value })}
                    >
                      {Object.entries(PET_TYPES).map(([type, { label }]) => <option key={type} value={type}>{label}</option>)}
                    </select>
                    <input
                      aria-label={`Pet ${index + 1} name`}
                      maxLength={24}
                      placeholder={PET_TYPES[pet.type].name}
                      value={pet.name}
                      onChange={(event) => updatePet(pet.id, { name: event.target.value })}
                    />
                  </div>
                  <button
                    type="button"
                    className="pets-icon-button"
                    onClick={() => updatePet(pet.id, { visible: !pet.visible })}
                    title={pet.visible ? 'Hide pet' : 'Show pet'}
                    aria-label={`${pet.visible ? 'Hide' : 'Show'} ${getPetName(pet)}`}
                  >
                    {pet.visible ? <Eye size={17} /> : <EyeOff size={17} />}
                  </button>
                  <button
                    type="button"
                    className="pets-icon-button pets-remove"
                    onClick={() => removePet(pet.id)}
                    title="Remove pet"
                    aria-label={`Remove ${getPetName(pet)}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="pets-panel" aria-labelledby="pet-settings">
            <div className="pets-panel-heading">
              <h2 id="pet-settings"><Footprints size={18} /> Pet settings</h2>
            </div>
            <label className="pet-setting">
              <span><strong>Show pets in the editor</strong><small>Show all companions marked visible.</small></span>
              <input type="checkbox" role="switch" checked={enabled} onChange={(event) => save({ enabled: event.target.checked })} />
            </label>
            <label className="pet-setting">
              <span><strong>Movement</strong><small>Choose how often pets move near their assigned spot.</small></span>
              <select value={movement} onChange={(event) => save({ movement: event.target.value })}>
                <option value="wander">Wander</option>
                <option value="quiet">Occasional</option>
                <option value="still">Stay put</option>
              </select>
            </label>
            <label className="pet-setting">
              <span><strong>Typing reactions</strong><small>Animate pets while you type.</small></span>
              <input type="checkbox" role="switch" checked={typingReactions} disabled={movement === 'still'} onChange={(event) => save({ typingReactions: event.target.checked })} />
            </label>
            <label className="pet-setting">
              <span><strong>Run feedback</strong><small>Have your first visible pet react to run results.</small></span>
              <input type="checkbox" role="switch" checked={runReactions} onChange={(event) => save({ runReactions: event.target.checked })} />
            </label>
          </section>
        </div>

        <section className="pets-library" aria-labelledby="pet-library">
          <div className="pets-panel-heading">
            <h2 id="pet-library">Pet library</h2>
            <span>{atLimit ? `You have all ${MAX_PETS} available pet slots` : `${pets.length} of ${MAX_PETS} pet slots used`}</span>
          </div>
          <ul className="pets-catalog">
            {Object.entries(PET_TYPES).map(([type, { label }]) => (
              <li key={type}>
                <div className="pets-catalog-art"><PetArt petType={type} /></div>
                <span>{label}</span>
                <button type="button" className="pets-button" onClick={() => addPet(type)} disabled={atLimit} aria-label={`Add ${label}`}>
                  <Plus size={15} /> Add pet
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
