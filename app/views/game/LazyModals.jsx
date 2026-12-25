import {
  SaveLoadModal, HelpModal, MapModal, AchievementsModal, GalleryModal, PortraitModal,
} from '../../components/GameModals.jsx';

export default function LazyModals({ activeModal, onSave, onLoad, onClose, images }) {
  if (activeModal === 'save') return <SaveLoadModal onSave={onSave} onLoad={onLoad} onClose={onClose} />;
  if (activeModal === 'help') return <HelpModal onClose={onClose} />;
  if (activeModal === 'map') return <MapModal onClose={onClose} />;
  if (activeModal === 'achievements') return <AchievementsModal onClose={onClose} />;
  if (activeModal === 'gallery') return <GalleryModal onClose={onClose} onPaintScene={images.paintCurrentScene} />;
  if (activeModal === 'portrait') return <PortraitModal onClose={onClose} onRepaint={images.repaintPortrait} />;
  return null;
}
