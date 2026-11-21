import { decisionItem } from './perdidasPorItem';
import { normalizarItemVentaPerdida } from '../../../utils/ventasPerdidasHelpers';
import {
  esDecisionItem,
  prepararDatosDecisionItem
} from '../../../utils/decisionItemHelpers';

/** Texto del modal de venta perdida cuando el ítem lo es por la regla única pero no trae ningún motivo cargado. */
const SIN_MOTIVO = 'Sin motivo registrado';

// La decisión del movimiento usa la regla única (`estadoFinalItem`, F8d commit 9a); si no sale ninguna, la solicitud Anulada sigue mandando.
const obtenerDecisionMovimiento = (movimiento = {}) => {
  const solicitud = movimiento.solicitudOriginal || {};
  const item = movimiento.itemOriginal || {};
  const decision = decisionItem(solicitud, item);

  if (decision) return decision;
  if (item.estadoItem === 'Anulado' || movimiento.estadoItem === 'Anulado' || solicitud.estado === 'Anulado') return 'Anulado';
  return null;
};

export const tieneMotivoConsultaMovimiento = (movimiento) => {
  if (!movimiento) return false;
  const item = movimiento.itemOriginal || {};

  return Boolean(
    movimiento.motivoAnulacion ||
    esDecisionItem(item) ||
    obtenerDecisionMovimiento(movimiento)
  );
};

export const obtenerTextoConsultaMovimiento = (movimiento) => {
  const decision = obtenerDecisionMovimiento(movimiento);
  if (decision === 'Venta Perdida') return 'Consultar motivo de venta perdida';
  if (decision === 'Rechazo') return 'Consultar motivo de rechazo';
  return 'Consultar motivo de anulación';
};

export const prepararDatosConsultaMovimiento = (movimiento) => {
  if (!movimiento) return null;

  const solicitudOriginal = movimiento.solicitudOriginal || {};
  const itemOriginal = movimiento.itemOriginal || {};
  const solicitudId = solicitudOriginal.id || movimiento.rfqId || '';
  const item = {
    ...itemOriginal,
    idx: movimiento.idxProducto,
    desc: itemOriginal.desc || itemOriginal.descripcion || movimiento.producto,
    producto: itemOriginal.producto || movimiento.producto,
    marca: itemOriginal.marca || movimiento.marca,
    motivoAnulacion: itemOriginal.motivoAnulacion || movimiento.motivoAnulacion,
    motivoVentaPerdida: itemOriginal.motivoVentaPerdida || movimiento.motivoVentaPerdida
  };
  const solicitud = {
    ...solicitudOriginal,
    id: solicitudId,
    correlativo: solicitudOriginal.correlativo || movimiento.correlativo,
    cliente: solicitudOriginal.cliente || movimiento.cliente
  };

  if (obtenerDecisionMovimiento(movimiento) === 'Venta Perdida') {
    // El normalizador cae a "Venta Perdida" cuando no hay motivo en ningún sitio (el nombre no puede ser un motivo real: lo descarta como placeholder).
    // En ese caso el modal dice "Sin motivo registrado" en lugar de repetir el título.
    const normalizado = normalizarItemVentaPerdida({ item, solicitud, fallbackIndex: movimiento.idxProducto || 0 });
    return {
      tipo: 'ventaPerdida',
      data: {
        ...solicitud,
        items: [normalizado.motivoNombre === 'Venta Perdida' ? { ...normalizado, motivoNombre: SIN_MOTIVO } : item]
      }
    };
  }

  const decision = prepararDatosDecisionItem({
    solicitud,
    item,
    fallbackIndex: movimiento.idxProducto || 0
  });

  return {
    tipo: 'decision',
    data: {
      ...decision,
      solicitudId,
      correlativo: solicitud.correlativo,
      cliente: solicitud.cliente,
      items: [decision]
    }
  };
};
