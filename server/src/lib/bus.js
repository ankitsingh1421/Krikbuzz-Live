import { EventEmitter } from 'node:events';

/**
 * In-process event bus. Features never import each other's internals; they talk through events:
 *   'ball'           (ballDoc)                  a delivery was stored
 *   'over:complete'  ({matchId,round,innings,over,runs})
 *   'innings:end'    ({matchId,round,innings,scoreboard,balls,ctx})
 *   'match:end'      ({matchId,round,result})
 *   'round:new'      ({matchId,round})
 *   'broadcast'      (matchId, message)         send a JSON message to every fan of a match
 */
export const bus = new EventEmitter();
bus.setMaxListeners(50);
