import React from 'react';
import { PointerBench } from './PointerBench';
import { Array2DBench } from './Array2DBench';
import { RecursionBench } from './RecursionBench';
import { StructLayoutBench } from './StructLayoutBench';
import { LinkedListBench } from './LinkedListBench';

export type VisualizerId =
  | 'pointer_ops'
  | 'array2d_memory'
  | 'recursion_stack'
  | 'struct_layout'
  | 'linked_list_ops';

export { PointerBench, Array2DBench, RecursionBench, StructLayoutBench, LinkedListBench };

export const ConceptInstrument: React.FC<{ visualizerId: VisualizerId }> = ({ visualizerId }) => {
  switch (visualizerId) {
    case 'pointer_ops':
      return <PointerBench compact={false} />;
    case 'array2d_memory':
      return <Array2DBench />;
    case 'recursion_stack':
      return <RecursionBench />;
    case 'struct_layout':
      return <StructLayoutBench />;
    case 'linked_list_ops':
      return <LinkedListBench />;
    default:
      return null;
  }
};
