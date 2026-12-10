import { useParams, Navigate, useNavigate } from 'react-router-dom';
import { ProjectStoreDetailModal } from '../components/ProjectStoreDetailModal';
import { projects } from '../projects';
import { useDeviceContext } from '../device/deviceContext';
import { useCloseRoute } from '../hooks/useCloseRoute';
import { useEntitlement } from '../auth/authContext';
import { getKit, isAvailable } from '../auth/kits';
import { EMBED_KIT } from '../lib/embed';

export function KitDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const device = useDeviceContext();
  const close = useCloseRoute('/');
  const owned = useEntitlement(id);

  const project = projects.find((p) => p.id === id);

  // Unknown or not-yet-built kit: send them back to the store rather than
  // silently showing a different kit (the old fallback behaviour).
  if (!project || !isAvailable(id)) {
    return <Navigate to="/" replace />;
  }

  return (
    <ProjectStoreDetailModal
      isOpen
      project={project}
      owned={owned}
      kitName={getKit(id)?.name || project.name}
      // Embedded, the kit IS the page - closing it would only lead back here.
      onClose={EMBED_KIT ? null : close}
      onUploadCode={(codeToUpload) => device.runUpload(codeToUpload || project.code)}
      // A lab hands its blocks across in router state, so Block Studio opens
      // on the experiment the student was just working in. Plain navigation
      // when there is nothing to carry.
      onOpenBlockCode={(importProgram) =>
        navigate('/code', importProgram ? { state: { importProgram } } : undefined)
      }
      onOpenSerialMonitor={() => navigate('/monitor')}
      device={device}
    />
  );
}
