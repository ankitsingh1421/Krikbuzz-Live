// Fictional teams and players so the demo never depends on real-player data.
export const TITLE = 'Mavericks vs Dynamos · Krikbuzz Premier Demo';

export const TEAMS = [
  {
    name: 'Mumbai Mavericks',
    short: 'MUM',
    players: ['Arjun Rane', 'Rohan Desai', 'Vikram Pawar', 'Karan Shinde', 'Sameer Kulkarni', 'Aditya Joshi',
      'Nikhil More', 'Tanmay Gokhale', 'Pranav Salvi', 'Harshad Naik', 'Yash Bhosale'],
  },
  {
    name: 'Delhi Dynamos',
    short: 'DEL',
    players: ['Aman Khanna', 'Rishi Malhotra', 'Kabir Sethi', 'Dev Arora', 'Ishaan Bajaj', 'Manav Kapoor',
      'Siddharth Ahuja', 'Tarun Bedi', 'Varun Chopra', 'Lakshya Grover', 'Ujjwal Sood'],
  },
];

/** Batting / bowling lineup for an innings of a given round. Teams alternate who bats first. */
export function inningsCtx({ round, innings, oversPerInnings, target = null }) {
  const firstBat = round % 2;
  const battingIdx = innings === 1 ? firstBat : 1 - firstBat;
  const bat = TEAMS[battingIdx];
  const bowl = TEAMS[1 - battingIdx];
  return {
    battingTeam: bat.short,
    bowlingTeam: bowl.short,
    battingOrder: bat.players,
    bowlingOrder: bowl.players.slice(-5), // five bowlers rotate, never two overs in a row
    oversPerInnings,
    target: innings === 2 ? target : null,
  };
}
