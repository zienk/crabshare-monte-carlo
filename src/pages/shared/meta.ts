import type { FieldMeta } from '../../engine/defaults';

type Meta = Omit<FieldMeta, 'key' | 'min' | 'max' | 'step'>;

// Two choices that have no entry in the metadata of the engine.
export const SHAPE_META: Meta = {
  label: 'Cách bốc số ngẫu nhiên',
  unit: '',
  help: 'Từ ba mức thấp, thường gặp và cao, số của mỗi lô rơi gần mức thường gặp nhiều hay ít.',
  provenance: 'assumption',
  note: 'Dồn về giữa là phân phối PERT, rải rộng hơn là phân phối tam giác. Nhóm chọn PERT.',
  sources: [],
};
export const STOP_META: Meta = {
  label: 'Dừng khi cua sống chỉ còn',
  unit: '',
  help: 'Số cua còn sống xuống tới mức này thì nhà đầu tư biểu quyết bán sớm.',
  provenance: 'assumption',
  note: 'Đây là cách mô phỏng quyết định của nhà đầu tư, không mô phỏng từng phiếu bầu.',
  sources: [],
};
