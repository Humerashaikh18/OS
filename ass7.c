#include <stdio.h>
int main() {
    int n, i;
    float sum;
    int bt[20],at[20], wt[20], tat[20];
    printf("Enter number of processes: ");
    scanf("%d", &n);
    printf("Enter Burst Time:\n");
    for(i = 0; i < n; i++) {
        scanf("%d", &bt[i]);
    }
    printf("Enter Arrival Time:\n");
    for(i = 0; i < n; i++) {
        scanf("%d", &at[i]);
    }
    wt[0] = 0;
    
    for(i = 1; i < n; i++) {
        int prev_complete = wt[i-1] + bt[i-1];

        if(prev_complete < at[i]) {
            wt[i] = at[i] - prev_complete;
        } else {
            wt[i] = prev_complete - at[i];
        }
    }
    for(i = 0; i < n; i++) {
        tat[i] = wt[i] + bt[i];
    }
    printf("\nProcess\tBT\tWT\tTAT\n");
    for(i = 0; i < n; i++) {
        printf("P%d\t%d\t%d\t%d\n", i+1, bt[i], wt[i], tat[i]);
        sum= sum+wt[i];
    }
    printf("Average Waiting Time: ");
    printf("%f",sum/n);
 return 0;
}